import XCTest

/// Opens every screen of the installed Dorkroom app by its link and runs
/// Apple's accessibility audit on it, one screenful at a time. Findings are
/// written to a file instead of failing the test, so one run reports them all;
/// `report.ts` decides what fails the job.
///
/// Settings arrive as environment variables (`TEST_RUNNER_` is stripped by
/// xcodebuild): `AUDIT_SCREENS`, a file of `name<TAB>path<TAB>press` lines,
/// `AUDIT_OUT`, the folder to write to, and `AUDIT_SIZE`, `default` or
/// `largest`.
@MainActor
final class AuditTests: XCTestCase {
  private let app = XCUIApplication(bundleIdentifier: "art.dorkroom.mobile")
  private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  /// A long list (recipes) repeats its rows, so a few screenfuls are enough.
  private let maxPages = 6

  private static let typeNames: [(XCUIAccessibilityAuditType, String)] = [
    (.contrast, "contrast"),
    (.elementDetection, "elementDetection"),
    (.hitRegion, "hitRegion"),
    (.sufficientElementDescription, "sufficientElementDescription"),
    (.dynamicType, "dynamicType"),
    (.textClipped, "textClipped"),
    (.trait, "trait"),
  ]

  private struct Issue {
    let check: String
    let element: String
    let bounds: String
    let detail: String
  }

  func testEveryScreen() throws {
    continueAfterFailure = true
    let environment = ProcessInfo.processInfo.environment
    let screensFile = try XCTUnwrap(environment["AUDIT_SCREENS"])
    let out = URL(fileURLWithPath: try XCTUnwrap(environment["AUDIT_OUT"]))
    let largest = environment["AUDIT_SIZE"] == "largest"
    // The largest size is about layout. Contrast does not change with it, and
    // the Dynamic Type check sets its own sizes.
    let types: [XCUIAccessibilityAuditType] =
      largest
      ? [.textClipped, .hitRegion, .sufficientElementDescription, .elementDetection]
      : Self.typeNames.map { $0.0 }

    try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
    let results = out.appendingPathComponent("results.tsv")
    if !FileManager.default.fileExists(atPath: results.path) {
      FileManager.default.createFile(atPath: results.path, contents: nil)
    }
    let file = try FileHandle(forWritingTo: results)
    defer { try? file.close() }
    try file.seekToEnd()
    let write: ([String]) -> Void = { cells in
      let line = cells.map(Self.oneLine).joined(separator: "\t") + "\n"
      print("audit: " + line, terminator: "")
      try? file.write(contentsOf: Data(line.utf8))
    }

    let list = try String(contentsOfFile: screensFile, encoding: .utf8)
    for line in list.split(separator: "\n") {
      let cells = line.split(separator: "\t", omittingEmptySubsequences: false).map(String.init)
      guard cells.count == 3 else {
        write(["incomplete", cells[0], "bad line in the screen list"])
        continue
      }
      audit(name: cells[0], path: cells[1], press: cells[2], types: types, out: out, write: write)
    }
  }

  private func audit(
    name: String, path: String, press: String, types: [XCUIAccessibilityAuditType],
    out: URL, write: ([String]) -> Void
  ) {
    guard let url = URL(string: "dorkroom:///" + path) else {
      write(["incomplete", name, "not a link: " + path])
      return
    }
    // A cold start each time, so no screen inherits another one's state.
    app.terminate()
    app.open(url)
    answerSystemPrompts()
    guard app.wait(for: .runningForeground, timeout: 60) else {
      write(["incomplete", name, "the app did not come to the front"])
      return
    }
    settle(atLeast: 4)
    answerSystemPrompts()

    if !press.isEmpty {
      let named = NSPredicate(format: "label CONTAINS[c] %@", press)
      let button = app.buttons.matching(named).firstMatch
      let target =
        button.waitForExistence(timeout: 10)
        ? button : app.descendants(matching: .any).matching(named).firstMatch
      guard target.exists else {
        write(["incomplete", name, "nothing labelled \"" + press + "\" to press"])
        return
      }
      target.tap()
      settle(atLeast: 2)
    }

    var seen = Set<String>()
    var opening: [String] = []
    var reachedEnd = false
    var page = 0
    while page < maxPages {
      page += 1
      let before = visibleContent()
      if page == 1 { opening = Array(before.labels.prefix(6)) }
      if before.labels.contains(where: { $0.contains("Something went wrong") }) {
        write(["incomplete", name, "the app's error screen is showing"])
      }
      let image = out.appendingPathComponent("\(name)-p\(page).png")
      try? XCUIScreen.main.screenshot().pngRepresentation.write(to: image)

      let (issues, failures) = runAudit(types)
      var unplacedTextStays: Bool?
      for issue in issues {
        var level = "ERROR"
        var detail = issue.detail
        if Self.isUnplacedText(issue) {
          let stays = unplacedTextStays ?? unplacedTextStaysWhenMoved()
          unplacedTextStays = stays
          if !stays {
            level = "INFO"
            detail += " Gone once the screen was scrolled a little, so it was text cut by an edge or a bar."
          }
        }
        let key = [issue.check, issue.element, level, detail].joined(separator: "|")
        guard seen.insert(key).inserted else { continue }
        write([
          "issue", name, String(page), level, issue.check, issue.element, issue.bounds, detail,
        ])
      }
      for failure in failures { write(["incomplete", name, failure]) }
      guard app.state == .runningForeground else {
        write(["incomplete", name, "the app closed during the audit"])
        return
      }

      guard app.scrollViews.firstMatch.exists || app.tables.firstMatch.exists
        || app.collectionViews.firstMatch.exists
      else {
        reachedEnd = true
        break
      }
      app.swipeUp()
      settle(atLeast: 1)
      if visibleContent().signature == before.signature {
        reachedEnd = true
        break
      }
    }
    write([
      "screen", name, String(page), reachedEnd ? "to the end" : "stopped before the end",
      opening.joined(separator: " / "),
    ])
  }

  /// The audit reads the picture of the screen and looks for an element behind
  /// each text it finds. It cannot say which text it means.
  private static func isUnplacedText(_ issue: Issue) -> Bool {
    issue.check == "elementDetection" && issue.element == noElement
  }

  /// Text cut in half by the screen's edge, or seen through the glass tab bar,
  /// reads as letters no element has. Text that no element describes is still
  /// there after a short scroll; a cut line is not.
  private func unplacedTextStaysWhenMoved() -> Bool {
    guard app.scrollViews.firstMatch.exists || app.tables.firstMatch.exists
      || app.collectionViews.firstMatch.exists
    else { return true }
    let middle = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    for distance in [-60.0, 95.0] {
      let end = middle.withOffset(CGVector(dx: 0, dy: distance))
      middle.press(
        forDuration: 0.05, thenDragTo: end, withVelocity: .slow, thenHoldForDuration: 0.3)
      settle(atLeast: 1)
      let (issues, failures) = runAudit([.elementDetection])
      if failures.isEmpty && !issues.contains(where: Self.isUnplacedText) { return false }
    }
    return true
  }

  /// Runs the checks together. If that throws (a check can time out), runs them
  /// one by one, up to three times each, so a single check that cannot finish is named and
  /// the others still count.
  private func runAudit(_ types: [XCUIAccessibilityAuditType]) -> ([Issue], [String]) {
    var issues: [Issue] = []
    let collect: (XCUIAccessibilityAuditIssue) throws -> Bool = { issue in
      issues.append(Self.describe(issue))
      return true  // Handled here: do not fail the test.
    }
    do {
      try app.performAccessibilityAudit(for: XCUIAccessibilityAuditType(types), collect)
      return (issues, [])
    } catch {
      issues = []
    }
    var failures: [String] = []
    for type in types {
      // A long list on a busy machine can run past the audit's own time limit.
      for attempt in 1...3 {
        let before = issues
        do {
          try app.performAccessibilityAudit(for: type, collect)
          break
        } catch {
          issues = before
          if attempt == 3 {
            failures.append("\(Self.name(of: type)) did not run: \(error.localizedDescription)")
          } else {
            settle(atLeast: 5)
          }
        }
      }
    }
    return (issues, failures)
  }

  private static let noElement = "(no element given)"

  private static func name(of type: XCUIAccessibilityAuditType) -> String {
    let names = typeNames.filter { type.contains($0.0) }.map { $0.1 }
    return names.isEmpty ? "type \(type.rawValue)" : names.joined(separator: "+")
  }

  private static func describe(_ issue: XCUIAccessibilityAuditIssue) -> Issue {
    let detail = issue.compactDescription + ": " + issue.detailedDescription
    // `snapshot()` throws for an element that has gone; its plain properties
    // would fail the test.
    guard let element = issue.element, let now = try? element.snapshot() else {
      return Issue(
        check: name(of: issue.auditType), element: noElement, bounds: "", detail: detail)
    }
    var facts = [kind(now.elementType)]
    if !now.identifier.isEmpty { facts.append("id " + now.identifier) }
    let frame = now.frame
    return Issue(
      check: name(of: issue.auditType),
      element: "\"" + String(now.label.prefix(120)) + "\" (" + facts.joined(separator: ", ") + ")",
      bounds:
        "[x \(Int(frame.minX)), y \(Int(frame.minY)), \(Int(frame.width)) x \(Int(frame.height)) pt]",
      detail: detail)
  }

  private nonisolated static func kind(_ type: XCUIElement.ElementType) -> String {
    switch type {
    case .button: return "button"
    case .staticText: return "text"
    case .image: return "image"
    case .textField: return "text field"
    case .textView: return "text view"
    case .searchField: return "search field"
    case .slider: return "slider"
    case .switch: return "switch"
    case .link: return "link"
    case .cell: return "cell"
    case .scrollView: return "scroll view"
    case .navigationBar: return "navigation bar"
    case .tabBar: return "tab bar"
    case .other: return "other"
    default: return "element type \(type.rawValue)"
    }
  }

  private nonisolated static func oneLine(_ text: String) -> String {
    text.components(separatedBy: .whitespacesAndNewlines)
      .filter { !$0.isEmpty }.joined(separator: " ")
  }

  /// The labels on screen, and a text that changes when anything moves.
  private func visibleContent() -> (labels: [String], signature: String) {
    guard let root = try? app.snapshot() else { return ([], "") }
    var labels: [String] = []
    var parts: [String] = []
    var pending: [any XCUIElementSnapshot] = [root]
    while let node = pending.popLast() {
      pending.append(contentsOf: node.children.reversed())
      guard !node.label.isEmpty, root.frame.intersects(node.frame) else { continue }
      labels.append(node.label)
      parts.append("\(node.label)@\(Int(node.frame.minY))")
    }
    return (labels, parts.joined(separator: "\n"))
  }

  /// Waits until two looks in a row are the same, for at most 25 seconds.
  private func settle(atLeast seconds: TimeInterval) {
    Thread.sleep(forTimeInterval: seconds)
    let deadline = Date().addingTimeInterval(25)
    var last = visibleContent().signature
    while Date() < deadline {
      Thread.sleep(forTimeInterval: 1)
      let now = visibleContent().signature
      if now == last && !now.isEmpty { return }
      last = now
    }
  }

  /// iOS may ask before a link opens the app, and the app may ask for a
  /// permission. Both alerts belong to SpringBoard.
  private func answerSystemPrompts() {
    for label in ["Open", "Allow While Using App", "Allow", "OK"] {
      let button = springboard.alerts.buttons[label]
      if button.waitForExistence(timeout: label == "Open" ? 2 : 0.2) { button.tap() }
    }
  }
}
