# Website links that open the app

A link such as `https://dorkroom.art/lenses?focal=80&from=6x6&to=35mm` can open
the matching calculator in the app, filled in. The app side is done and tested:

- `src/lib/website-calculator-link.ts` turns the link into the app's own route.
  `WEBSITE_CALCULATOR_PATHS` is the list of pages it covers.
- Android: the `intentFilters` in `app.json` claim those pages.
- iOS: nothing claims them yet. See step 2.

Until the two files below are on the website, every link keeps opening in the
browser. (Android 11 and older may ask which app to use.) They are templates
because they need ids that only the account owner has. Do not publish them with
the placeholders in: the systems cache what they fetch.

`/development` is left out on purpose. Those links can carry a whole custom
recipe, and the app cannot import one yet.

## 1. Put the two files on the website

| Template                                       | Publish as                                                          | Fill in                                                                                                                          |
| ---------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `apple-app-site-association.template.json`     | `apps/dorkroom/public/.well-known/apple-app-site-association` (no extension) | Apple Team ID: developer.apple.com, Membership details                                                                           |
| `assetlinks.template.json`                     | `apps/dorkroom/public/.well-known/assetlinks.json`                  | SHA-256 of the **app signing key**, not the upload key: Play Console, Test and release, App integrity, Play app signing          |

To open links in builds installed outside the Play Store too, add the SHA-256 of
the key that signs those to the same list (`eas credentials` shows it).

Apple's file has no extension, so its content type must be set. Add this to
`routes` in the root `vercel.json`, before `{ "handle": "filesystem" }`:

```json
{
  "src": "/.well-known/apple-app-site-association",
  "headers": { "content-type": "application/json" },
  "continue": true
}
```

After the deploy, both must answer 200 with `application/json` and no redirect:

```bash
curl -sI https://dorkroom.art/.well-known/apple-app-site-association
curl -sI https://dorkroom.art/.well-known/assetlinks.json
```

The website answers unknown paths with its front page, so check the content type
and the body, not only the status.

## 2. Turn it on for iOS

This needs the Associated Domains capability on the app's identifier at
developer.apple.com (Identifiers, `art.dorkroom.mobile`), and a new provisioning
profile after that. It is off because a signed build fails when the app asks for
the capability and its profile does not have it. With the capability in place,
add to `ios` in `app.json`:

```json
"associatedDomains": ["applinks:dorkroom.art"]
```

Then run `eas build --platform ios --profile preview` once in your own terminal,
so eas-cli can refresh the profile. Apple fetches its file through its own cache
when the app is installed, so publish the file first and reinstall to retest.

## 3. Check it

- iOS: paste a link in Notes and tap it. Typing it in Safari does not count.
- Android: `adb shell pm get-app-links art.dorkroom.mobile` should say
  `verified` for `dorkroom.art`, then
  `adb shell am start -a android.intent.action.VIEW -d "https://dorkroom.art/stops?time=10&stops=1"`.

Once it works, tell people: add a line to `CHANGELOG.md` saying that links to
calculators on dorkroom.art now open in the app, filled in.
