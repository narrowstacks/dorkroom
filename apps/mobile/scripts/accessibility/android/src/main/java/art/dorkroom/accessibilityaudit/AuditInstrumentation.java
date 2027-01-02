package art.dorkroom.accessibilityaudit;

import android.accessibilityservice.AccessibilityServiceInfo;
import android.app.Activity;
import android.app.Instrumentation;
import android.app.UiAutomation;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.util.Base64;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction;
import com.google.android.apps.common.testing.accessibility.framework.AccessibilityCheckPreset;
import com.google.android.apps.common.testing.accessibility.framework.AccessibilityCheckResult.AccessibilityCheckResultType;
import com.google.android.apps.common.testing.accessibility.framework.AccessibilityHierarchyCheck;
import com.google.android.apps.common.testing.accessibility.framework.AccessibilityHierarchyCheckResult;
import com.google.android.apps.common.testing.accessibility.framework.Parameters;
import com.google.android.apps.common.testing.accessibility.framework.uielement.AccessibilityHierarchyAndroid;
import com.google.android.apps.common.testing.accessibility.framework.uielement.ViewHierarchyElement;
import com.google.android.apps.common.testing.accessibility.framework.utils.contrast.BitmapImage;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.TimeoutException;
import java.util.function.Consumer;
import java.util.function.Predicate;

/**
 * Opens every screen of the installed Dorkroom app by its link and runs Google's Accessibility Test
 * Framework on it, one screenful at a time. Findings go to a file, so one run reports them all;
 * {@code report.ts} decides what fails the job.
 *
 * <p>Arguments: {@code screens}, base64 of {@code name<TAB>path<TAB>press} lines, and {@code size},
 * the name of the folder in this app's files to write to.
 */
public final class AuditInstrumentation extends Instrumentation {
  private static final String APP = "art.dorkroom.mobile";

  /** A long list (recipes) repeats its rows, so a few screenfuls are enough. */
  private static final int MAX_PAGES = 6;

  private Bundle arguments;
  private UiAutomation device;
  private File out;
  private OutputStream results;

  @Override
  public void onCreate(Bundle arguments) {
    super.onCreate(arguments);
    this.arguments = arguments;
    start();
  }

  @Override
  public void onStart() {
    super.onStart();
    Bundle summary = new Bundle();
    int code = Activity.RESULT_CANCELED;
    try {
      auditAll();
      summary.putString("audit", "finished");
      code = Activity.RESULT_OK;
    } catch (IOException | RuntimeException e) {
      summary.putString("audit", "stopped: " + e);
    }
    finish(code, summary);
  }

  private void auditAll() throws IOException {
    String list =
        new String(
            Base64.decode(arguments.getString("screens", ""), Base64.DEFAULT),
            StandardCharsets.UTF_8);
    out = new File(getTargetContext().getFilesDir(), arguments.getString("size", "default"));
    if (!out.isDirectory() && !out.mkdirs()) throw new IOException("cannot create " + out);
    device = getUiAutomation();
    AccessibilityServiceInfo info = device.getServiceInfo();
    // The checks read a view's importance themselves, so they get every view.
    info.flags |=
        AccessibilityServiceInfo.FLAG_INCLUDE_NOT_IMPORTANT_VIEWS
            | AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS
            | AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS;
    device.setServiceInfo(info);
    try (OutputStream stream = new FileOutputStream(new File(out, "results.tsv"), true)) {
      results = stream;
      for (String line : list.split("\n")) {
        if (line.isEmpty()) continue;
        String[] cells = line.split("\t", -1);
        if (cells.length != 3) {
          write("incomplete", cells[0], "bad line in the screen list");
          continue;
        }
        try {
          audit(cells[0], cells[1], cells[2]);
        } catch (RuntimeException e) {
          write("incomplete", cells[0], "the audit stopped: " + e);
        }
      }
    }
  }

  private void audit(String name, String path, String press) throws IOException {
    // A cold start each time, so no screen inherits another one's state.
    shell("am force-stop " + APP);
    shell("am start -W -a android.intent.action.VIEW -d dorkroom:///" + path + " -p " + APP);
    AccessibilityNodeInfo root = settle(4000);
    if (root == null) {
      write("incomplete", name, "the app did not come to the front");
      return;
    }
    if (!press.isEmpty()) {
      AccessibilityNodeInfo target = find(root, node -> label(node).contains(press));
      while (target != null && !target.isClickable()) target = target.getParent();
      if (target == null || !target.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
        write("incomplete", name, "nothing labelled \"" + press + "\" to press");
        return;
      }
      root = settle(2000);
    }

    Set<String> seen = new HashSet<>();
    String opening = "";
    String end = "stopped before the end";
    int page = 0;
    while (page < MAX_PAGES) {
      page++;
      if (root == null) {
        write("incomplete", name, "the app closed during the audit");
        return;
      }
      if (page == 1) opening = openingLabels(root);
      if (find(root, node -> label(node).contains("Something went wrong")) != null) {
        write("incomplete", name, "the app's error screen is showing");
      }
      check(name, page, root, seen);

      AccessibilityNodeInfo list = largestScrollable(root);
      if (list == null) {
        end = "to the end";
        break;
      }
      if (!list.performAction(AccessibilityAction.ACTION_SCROLL_DOWN.getId())) {
        write("incomplete", name, "could not scroll past part " + page);
        break;
      }
      root = settle(1000);
    }
    write("screen", name, String.valueOf(page), end, opening);
  }

  private void check(String name, int page, AccessibilityNodeInfo root, Set<String> seen)
      throws IOException {
    Parameters parameters = new Parameters();
    Bitmap screenshot = device.takeScreenshot();
    if (screenshot == null) {
      write("incomplete", name, "no screenshot, so contrast was not checked");
    } else {
      // The contrast checks read pixels, which a hardware bitmap refuses.
      if (screenshot.getConfig() != Bitmap.Config.ARGB_8888) {
        screenshot = screenshot.copy(Bitmap.Config.ARGB_8888, false);
      }
      parameters.putScreenCapture(new BitmapImage(screenshot));
      try (OutputStream image = new FileOutputStream(new File(out, name + "-p" + page + ".png"))) {
        screenshot.compress(Bitmap.CompressFormat.PNG, 100, image);
      }
    }
    AccessibilityHierarchyAndroid hierarchy =
        AccessibilityHierarchyAndroid.newBuilder(root, getTargetContext()).build();
    for (AccessibilityHierarchyCheck check :
        AccessibilityCheckPreset.getAccessibilityHierarchyChecksForPreset(
            AccessibilityCheckPreset.LATEST)) {
      String checkName = check.getClass().getSimpleName();
      List<AccessibilityHierarchyCheckResult> found;
      try {
        found = check.runCheckOnHierarchy(hierarchy, null, parameters);
      } catch (RuntimeException e) {
        write("incomplete", name, checkName + " did not run: " + e);
        continue;
      }
      for (AccessibilityHierarchyCheckResult result : found) {
        AccessibilityCheckResultType type = result.getType();
        if (type != AccessibilityCheckResultType.ERROR
            && type != AccessibilityCheckResultType.WARNING
            && type != AccessibilityCheckResultType.INFO) {
          continue;
        }
        ViewHierarchyElement element = result.getElement();
        if (checkName.startsWith("TextContrast") && isDisabled(element)) continue;
        if (checkName.startsWith("SpeakableTextPresent") && hasLabel(root, element)) continue;
        String described = element == null ? "(no element given)" : describe(element);
        String bounds = element == null ? "" : bounds(element);
        // The same element shows again on the next screenful. One with no name
        // is told apart by its place.
        String key = checkName + "|" + result.getResultId() + "|" + described;
        if (described.startsWith("\"\"")) key += "|" + page + "|" + bounds;
        if (seen.add(key)) {
          write(
              "issue",
              name,
              String.valueOf(page),
              type.name(),
              checkName,
              described,
              bounds,
              message(result));
        }
      }
    }
  }

  /** Contrast rules leave out controls that cannot be used (WCAG 1.4.3). */
  private static boolean isDisabled(ViewHierarchyElement element) {
    for (ViewHierarchyElement e = element; e != null; e = e.getParentView()) {
      if (!e.isEnabled()) return true;
    }
    return false;
  }

  /**
   * Google's framework knows only a label that points at its field (labelFor). React Native points
   * the field at its label (labeledBy), which is what TalkBack reads, so that is looked up here.
   */
  private static boolean hasLabel(AccessibilityNodeInfo root, ViewHierarchyElement element) {
    String id = element == null ? null : element.getResourceName();
    if (id == null) return false;
    AccessibilityNodeInfo field = find(root, node -> id.equals(node.getViewIdResourceName()));
    AccessibilityNodeInfo name = field == null ? null : field.getLabeledBy();
    return name != null && !label(name).trim().isEmpty();
  }

  private static String message(AccessibilityHierarchyCheckResult result) {
    try {
      return result.getMessage(Locale.ENGLISH).toString();
    } catch (RuntimeException e) {
      // The framework's own texts could not be read; its numbers still can.
      return "result " + result.getResultId() + " " + result.getMetadata();
    }
  }

  private static String describe(ViewHierarchyElement element) {
    String label = labelOf(element);
    // A control with no name of its own is known by the text inside it.
    for (ViewHierarchyElement inner : element.getSelfAndAllDescendants()) {
      if (!label.isEmpty()) break;
      label = labelOf(inner);
    }
    if (label.length() > 120) label = label.substring(0, 120);
    String facts = String.valueOf(element.getClassName());
    if (element.getResourceName() != null) facts += ", id " + element.getResourceName();
    return "\"" + label + "\" (" + facts + ")";
  }

  private static String labelOf(ViewHierarchyElement element) {
    if (element.getContentDescription() != null) return element.getContentDescription().toString();
    return element.getText() == null ? "" : element.getText().toString();
  }

  private String bounds(ViewHierarchyElement element) {
    float density = getTargetContext().getResources().getDisplayMetrics().density;
    var box = element.getBoundsInScreen();
    return String.format(
        Locale.ENGLISH,
        "[x %.0f, y %.0f, %.0f x %.0f dp]",
        box.getLeft() / density,
        box.getTop() / density,
        box.getWidth() / density,
        box.getHeight() / density);
  }

  private static String label(AccessibilityNodeInfo node) {
    CharSequence text =
        node.getContentDescription() != null ? node.getContentDescription() : node.getText();
    return text == null ? "" : text.toString();
  }

  private static void visit(AccessibilityNodeInfo node, Consumer<AccessibilityNodeInfo> visitor) {
    if (node == null || !node.isVisibleToUser()) return;
    visitor.accept(node);
    for (int i = 0; i < node.getChildCount(); i++) visit(node.getChild(i), visitor);
  }

  private static AccessibilityNodeInfo find(
      AccessibilityNodeInfo root, Predicate<AccessibilityNodeInfo> wanted) {
    List<AccessibilityNodeInfo> found = new ArrayList<>();
    visit(
        root,
        node -> {
          if (found.isEmpty() && wanted.test(node)) found.add(node);
        });
    return found.isEmpty() ? null : found.get(0);
  }

  /** The largest view that can still scroll down, or null at the end of the screen. */
  private static AccessibilityNodeInfo largestScrollable(AccessibilityNodeInfo root) {
    AccessibilityNodeInfo[] largest = {null};
    long[] area = {0};
    visit(
        root,
        node -> {
          if (!node.getActionList().contains(AccessibilityAction.ACTION_SCROLL_DOWN)) return;
          Rect box = new Rect();
          node.getBoundsInScreen(box);
          long size = (long) box.width() * box.height();
          if (size > area[0]) {
            area[0] = size;
            largest[0] = node;
          }
        });
    return largest[0];
  }

  private static String openingLabels(AccessibilityNodeInfo root) {
    List<String> labels = new ArrayList<>();
    visit(
        root,
        node -> {
          if (labels.size() < 6 && !label(node).isEmpty()) labels.add(label(node));
        });
    return String.join(" / ", labels);
  }

  /**
   * Waits until two looks in a row are the same, for at most 25 seconds more. Returns the app's
   * current tree, or null if the app is not in front.
   */
  private AccessibilityNodeInfo settle(long atLeastMs) {
    SystemClock.sleep(atLeastMs);
    try {
      device.waitForIdle(500, 5000);
    } catch (TimeoutException e) {
      // A screen with a moving value (the Meter) never goes idle.
    }
    long deadline = SystemClock.uptimeMillis() + 25000;
    AccessibilityNodeInfo root = null;
    String last = "";
    while (SystemClock.uptimeMillis() < deadline) {
      device.clearCache();
      root = device.getRootInActiveWindow();
      if (root != null && !APP.contentEquals(String.valueOf(root.getPackageName()))) root = null;
      String now = signature(root);
      if (!now.isEmpty() && now.equals(last)) break;
      last = now;
      SystemClock.sleep(1000);
    }
    return root;
  }

  private static String signature(AccessibilityNodeInfo root) {
    StringBuilder text = new StringBuilder();
    visit(
        root,
        node -> {
          Rect box = new Rect();
          node.getBoundsInScreen(box);
          if (!label(node).isEmpty()) text.append(label(node)).append('@').append(box.top).append('\n');
        });
    return text.toString();
  }

  /** Runs a shell command to its end. The device splits it on spaces; there is no quoting. */
  private void shell(String command) throws IOException {
    try (ParcelFileDescriptor output = device.executeShellCommand(command);
        InputStream stream = new ParcelFileDescriptor.AutoCloseInputStream(output)) {
      stream.readAllBytes();
    }
  }

  private void write(String... cells) throws IOException {
    List<String> clean = new ArrayList<>();
    for (String cell : cells) clean.add(cell.replaceAll("\\s+", " ").trim());
    results.write((String.join("\t", clean) + "\n").getBytes(StandardCharsets.UTF_8));
    results.flush();
  }
}
