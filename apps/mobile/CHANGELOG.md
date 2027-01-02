# Changelog Dorkroom Mobile

All notable changes to the `@dorkroom/mobile` app (iOS and Android) are documented here.
Web app changes live in the [root CHANGELOG](../../CHANGELOG.md).

This project uses [CalVer](https://calver.org/) date-based versioning: `YYYY.MM.DD`.

## [Unreleased]

### Added

- **One broken screen no longer takes the app down.** If a screen fails, it says so and offers Try again, and the rest of the app keeps working. Report on GitHub opens a report in your browser with the error and app version filled in; nothing from your film log goes with it, and you can read it before sending. A link to a page the app does not have now offers to open it on dorkroom.art. (#538, #536)

- **An app icon and a dark launch screen.** Dorkroom has its own icon, with dark and tinted versions, and opens on black instead of a white flash, so it is safe to launch in a dim room. (#531)

- **Dorkroom on Android.** The calculators, recipes, Film Log, Process Timer screens and settings now lay out for Android, with Material icons, a tab bar that always shows its labels, and the running timer above it on every tab.

- **Menus and long presses on Android.** The More menu, adding a favorite and every action on a logged frame open as a sheet from the bottom. Back closes the sheet and leaves you on the same screen.

- **A roll's map on Android, drawn on your phone.** Frames with a location show to scale with the same list underneath, and nothing is fetched or sent to draw it. "Open in Maps" hands one place to your map app, and only when you tap it.

- **Process Timer alerts on Android, with the phone locked.** A running timer keeps telling you when a stage is done and when to agitate, with sound and vibration, while the phone is locked or Dorkroom is in the background. A notification shows the current stage counting down and what comes next, with Pause, Resume and Skip. The run comes back if Android closes the app, and its alerts are set again after a restart. Dorkroom asks to send notifications the first time you start a timer; if they are off, the timer screen says so and has a button to turn them on.

- **Home screen widgets on Android.** Add Roll in the camera, Last answers, Process timer and Favorites from your launcher's widget list. They show your roll, your last results, the timer counting down and the tools you picked, and open the matching screen when you tap them. They never show notes, places or photos.

- **App shortcuts and Quick Settings tiles on Android.** Touch and hold the Dorkroom icon for Meter, Border, Exposure and Reciprocity. Quick Settings gains tiles for the light meter, Safelight mode, logging a frame and starting your last timer.
- **The light meter reads real exposure values on Android.** It takes the exposure time, ISO and aperture your phone's camera used for each frame and works out the light from those. If a camera does not report them, the Meter says so instead of showing a number it cannot stand behind. Calibration is kept for each phone model.

- **The negative inverter on Android.** Pick a photo, including HEIC, or use the live camera, then save the positive to your gallery or share it. Very large photos are opened at a smaller size on phones with less memory, and the export sheet tells you when that happened. Saving to the gallery needs Android 10 or later and live mode Android 9 or later; sharing works on every phone.
- **Back up your film log, and restore it on any phone.** Back up puts your rolls, frames, cameras, lenses, timer presets, favorites and, if you like, the photos on your frames into one file to keep somewhere safe. Restore reads that file on this phone or a new one, shows what is in it before anything changes, then merges it with your log or replaces it, and you can undo the last restore for 30 days. Merging two versions of one roll keeps the frames of both, so a frame you deleted may come back; the summary says so first. If your phone fills up part way through, the restore finishes the next time Dorkroom opens. Find both in Settings, in the Film Log's More menu (Back up takes the place of Export all data), and Restore on an empty Film Log. Text you saved from Export all data can be restored too. (#533)

- **Your film log in Android's own backup.** If your phone backs up to your Google Account, the film log goes with it, without the photos on frames: Google stops saving an app that passes 25 MB, and photos would stop the log being saved at all. Setting up a new phone from the old one copies the photos too.

- **Privacy Policy, Support and Open-source licenses in Settings.** Three new rows under About open the privacy policy (now covering this app), the support discussions page, and a screen with the license of Dorkroom and of every library in it, which you can read offline. (refs #537)

- **Ask Search a camera exposure question.** Type "f/8 1/125 to f/2.8", "f/8 1/125 iso 400", "sunny 16 iso 400", "ev 15" or "1/60 f5.6 +2 stops" and the answer appears, with a link that opens Camera Exposure filled in with your settings. (#550)

- **Favorite tools, under your thumb and on the Home Screen.** Long press a tool on the Shoot, Develop or Print screen and choose "Add to favorites"; a favorite shows a small star. Your favorites sit in a row at the bottom of Search, just above the tabs, so the tools you use every session are one tap away while you scroll; with none yet, the row offers "Add favorites". Edit favorites, from that row, puts them in order and adds or removes any tool, Film Log, Recipes and the Process Timer included, up to eight. A new Favorites widget shows four of them on the small size and all eight on the medium size, in your order, and opens the tool you tap. The widget needs the latest app build. (#734)

- **Camera brands, lens mounts and fixed-lens cameras.** A camera now has a brand and either a lens mount or a fixed lens, and a lens has a brand and a mount. Pick them from built-in lists of common film camera and lens makers and mounts, searchable by any usual name (type "L39", "LTM" or "voigtlander"), or add your own. A lens with a mount is offered on every camera with that mount, including bodies you add later, so you no longer pick the same lens for each body; the lens form shows which cameras it fits, and "Also use on" adds one more, for an adapted lens. A fixed-lens camera, such as a point and shoot or a Fuji GW690, keeps its own focal length and aperture, and logging a frame on it never asks for a lens. Cameras show as "Voigtländer Bessa R" across the app and in exports. Deleting a camera or a lens now asks first and says how many rolls or frames used it; those rolls and frames stay in your film log. Your existing cameras, lenses, rolls and frames stay exactly as they were until you edit them. (#733)

- **See a roll's frames on a map, and export them as GPX.** A roll whose frames have a location gets a Map button: it shows those frames as numbered pins, framed so you see them all, with the same frames listed underneath. Frames taken at the same spot share one pin. Tap a pin to see each of its frames with place and coordinates, and open any of them. Export GPX, next to Export CSV, shares a GPX file with one point per located frame, its time, and the aperture, shutter, lens, place and notes, ready for geotagging your scans. Opening the map loads map tiles from Apple for the area you look at; your coordinates stay on your phone. In Safelight mode the map stays hidden until you ask for it, because Apple Maps cannot be dimmed. The map needs the latest app build. (#719)

- **Find your rolls and recent recipes from the Home Screen, and ask Dorkroom a question.** Swipe down on the Home Screen and search for a roll or a recipe you opened recently by its name, then tap the result to open it in Dorkroom. A roll you delete disappears from the search, and its old result opens your film log. Nothing leaves your phone, and notes, places and locations are never included. "Ask Dorkroom", available in the Shortcuts app and to Siri, takes a question such as "how long for HP5 at 800 in DD-X" or "reciprocity for 30 seconds on HP5" and opens the app with the answer on Home. (#719)

- **Home Screen and Lock Screen widgets.** Three widgets to add from the widget gallery. Roll in the camera shows the roll the Meter logs to, with its EI, push or pull, camera and how many frames you have shot so far (a roll does not record how many frames it holds, so it counts up, not down); tap it to open that roll. Last answers shows the last result from Camera Exposure and Lenses. Process timer shows the current stage and counts down the stage and the whole run while a run is going, moves on to the next stage by itself even with the app closed, freezes while paused and says Done at the end; when nothing is running it names your last run. The widgets keep their normal dark look in Safelight mode. (#719)

- **Add where you were to a frame.** When you log a frame, tap "Add location" to save its GPS coordinates, and "Remove" to take them off again; the frame's row in the roll's list shows a small location mark, and CSV export gains Latitude, Longitude and Accuracy columns. Dorkroom asks for location only when you tap it, only while the app is open, and keeps the coordinates on your device unless you export a roll. A rough fix shows how far off it may be. (#719)

- **Your rolls follow you from Shoot to Print.** The roll in your camera has "Mark as shot" on the Shoot screen and on its own page, so the Meter moves on to your next roll. Develop now lists your shot rolls waiting to be developed, oldest first; tap one to see recipes for its film at the speed you shot it. When a Process Timer run finishes, a card offers to save it to the roll you were developing, with the recipe, dilution, temperature and the develop time you set; nothing is saved until you tap. A roll's page shows how it was developed, and "Mark as developed" records just the date if you do not use the timer. Print lists your most recently developed rolls, and tapping one opens it. (#719)

- **Dorkroom in Control Center.** Four controls you can add from Control Center's "Add a Control": Safelight mode switches the app red even while it is closed, so you can turn it on before the lights go off; Start last timer starts the Process Timer with the stages of your last run; Log a frame opens a new shot for the roll the Meter logs to (or your film log when no roll is active); and Open meter opens the Meter. (#719)

- **Time left in the smallest Dynamic Island.** When another app's activity shares the island, the Process Timer's small view now counts down the time left in the run instead of only showing a timer icon. It keeps the pause or check icon while paused or finished. (#719)

- **Smart lists, a stats line and CSV export in the Film Log.** The roll list has filters with counts (All, In camera, To develop, This year) and sorts rolls in the camera first, then waiting to be developed, then developed, newest first. Under them one line shows your rolls and frames this year, plus your most shot film and most used camera of all time. A roll's page has Export CSV, which shares a spreadsheet file of its frames named after the roll, camera and date, with each frame's local time. (#719)

- **The running timer above the tab bar.** While a Process Timer run is going, a small bar above the tabs shows the current stage and its time left on every screen, with a button to pause or resume. Tap it to go back to the timer. It tucks in beside the tab bar when the bar shrinks, and goes away when the run ends. (#719)

- **Your film log in Search.** Type a roll's name, a film, a camera, a lens, a roll's note or an ISO (`hp5`, `fm2`, `800`) in the search box on Home and your own rolls and cameras show up above the recipe and film results, under "Your film log". Tap a roll to open it, or a camera to open your gear. It works offline and while recipes and films are still loading. (#719)

- **The tab bar tucks away as you scroll.** On the recipe list, the Film Log list and a roll's shots the tab bar shrinks when you scroll down and comes back when you scroll up. Everywhere else it stays put. (#719)

- **Next-step links between tools.** Under an answer, a row now carries it to the next tool so you do not retype it. Reciprocity offers "Start a 3m 8s exposure", which loads the Process Timer with that time rounded to the second; press Start when you are ready. If a timer is already running or paused the row says "Timer running" and opens it instead. Resize offers "New print time", which opens Exposure with your original time and the stops difference, so Exposure's result can differ from Resize's in the last digit. The Meter shows a Reciprocity link when the shutter reads one second or longer, with that time (the full solved time on a night scene, not the dial's 30 seconds) and your roll's film when it matches one Reciprocity knows. (#719)

- **Log a frame from the Meter, with a place.** Pressing the shutter now opens a sheet that leaves the viewfinder visible: it shows the roll, the settings and the lens and place, and Log saves the frame. Pull it up to pick the lens, add a place and notes, or open More options; pull it down to cancel. Each shot can now carry a place (the shot form has a Place field too), shown in the roll and included in the export, and a new frame starts with the place from the last one. Reciprocity and Camera Exposure get a Save to roll row under the answer that logs it the same way when you have an active roll. (#719)

- **Safelight mode.** A switch that turns the app deep red on black, with outlines in place of glass, for working under a safelight. Turn it on from the light bulb button at the top right of any Print screen, or from Settings; while it is on the same button appears in Shoot and Develop so you can turn it off wherever you are. The status bar is hidden; the keyboard, photo picker and system alerts and sheets stay bright (the app asks before opening the photo picker while the mode is on), and camera and photo previews show as bright red images. It has not been tested as safe for photographic paper, and red light is not safe for film or colour paper. (#712)

- **Shoot, Develop and Print tabs.** The tab bar now follows where you are standing: Shoot (Meter, Film Log, Reciprocity, Camera Exposure, Lenses), Develop (Recipes, Process Timer, Inverter) and Print (Border, Exposure, Resize, Mat Cut). Each opens on a hub of tiles, so every tool is at most two taps away with nothing to set up. Lenses and Camera Exposure tiles show the last answer you got; the other tiles say what the tool does. Shoot also shows your active roll at the top; tap it to open the roll. (#712)

- **A Home screen that answers questions.** The app now opens on Home, with a search box at the top. Type what you want to know, such as `hp5 at 800 in dd-x`, `tri-x 2m` or `11x14 6x7 1.5`, and Home shows the answer (development time, reciprocity-corrected exposure, easel borders) with matching recipes, films, developers and tools below it. Suggestions appear as you type, and tapping an answer opens the matching calculator already filled in. Your searches stay on the device. The first time you open it, Home shows a worked example; after that it shows your last easel setup, the tools you used most recently and the recipes you opened last (the app has no way to save a recipe yet, so these are the ones you opened). (#528)

- **Negative inverter.** Photograph a negative on a light table, or pick one from Photos, and see the positive right away. The film base is found automatically (marked "Auto"), and you can still tap it yourself. Crop the frame, set a neutral grey, and adjust exposure, contrast, warmth, tint and saturation with a live preview. The conversion works like a darkroom print: a paper curve with clean whites and deep blacks, and white set from the most neutral bright area so warm light stays warm. Touch and hold the photo to compare with the negative. Save to Photos in one tap, or share, at the photo's full resolution. B&W and C-41. The editor fits on one screen without scrolling: the photo stays large, with one slider at a time under it and the export options and light-table tips behind the info button. (#527)
- **Rotate, flip and crop the positive.** Turn the photo a quarter turn either way, or mirror it left to right or top to bottom (for a negative shot emulsion side up). The crop now trims the saved and shared photo, not only the levels: the editor shows just the cropped frame, and the whole frame while you crop or pick the base. Saved and shared photos keep the turn and the crop at full resolution. (#527)
- **The inverter remembers your negative.** Leave the Inverter, switch tools or relaunch the app, and the photo comes back as you left it: crop, base, neutral, adjustments, film type and orientation. The photo is kept in the app until you load another or choose Close Photo in the info sheet. (#527)
- **Live negative inverter.** Point the camera at a negative on a light table and see the positive as it streams. The film base is found automatically, or tap Base to pick it; film type and the sliders work live, and the whole frame is metered. The camera meters for the film rather than the bright light table, raising exposure until the densest parts of a colour negative keep their blue, and a badge warns if blue is still clipping. Capture takes a full-resolution photo that opens in the editor with the same base and settings, ready to crop and save. It replaces the separate Take Photo button: to photograph a negative, open Live Camera and press the shutter. (#527)
- **Focus in the live inverter.** Tap the negative to focus there, as in the Camera app; the focus stays put until you tap again. Or open Focus and slide between near and far to set it by hand, with Autofocus to go back. Exposure keeps metering for the film either way.
- **Process timer you can leave and trust on the shelf.** The Process Timer is now its own tile in Develop. A running timer keeps going when you leave the screen: switch to another tool or the recipe list and come back to the same run. It counts from the clock, so it stays correct after the phone sleeps or the app is in the background. Stage ends and agitation cues now beep as well as buzz, and the screen stays awake during a run. If you put the app in the background mid-run, Dorkroom sends a notification with sound at each stage end and agitation cue, and clears them when you return. It asks to send notifications the first time you start a timer, and works without them if you say no. A new Settings switch, "Timer sounds in silent mode", lets the beeps play with the silent switch on (off by default). A run does not survive quitting the app. (fixes #535)
- **Process timer on the Lock Screen and in the Dynamic Island.** While a run is going, every stage shows with its own countdown, plus the time left in total, and keeps counting with the phone locked. Pause and Skip are on the Lock Screen too, and tapping it opens the timer. A stage that finishes while the phone is locked reads 0:00 and the next one is already counting; the highlighted stage catches up when you open the app. (#712)

### Changed

- **Mat Cut follows your metric setting.** With Metric chosen in Settings, sizes, borders, the drawing and the cutter settings read in centimeters, you type centimeters, and dragging a border moves in millimeters. Fractions of an inch work as before in Imperial. (#541)
- **Everything you tap is a full-size target.** Buttons, chips, rows and steppers across the app are now at least 44 points on iOS and 48 on Android, so small ones such as Filters, the stage arrows in the timer and the clear buttons are easier to hit.

- **Start your first roll without a detour.** With no camera saved, New roll lets you add one right there and then carries on with the roll.

- **A book marks the Film Log.** The film strip icon is gone from the app, its widgets and its controls.

- **Notes under settings and lists are larger.**

- **Small grey and red text is easier to read.** Labels, hints, placeholders, chevrons and the rose accent are a little lighter on the dark cards, and the same text is brighter in Safelight mode, which stays pure red on black.

- **Large text sizes reach the results.** Calculator answers, the Process Timer and the Meter now grow further with your text size. At the largest sizes the Meter shows its values two by two, recipe figures and button rows stack, and names wrap instead of being cut off.

- **The Meter tells you why there is no reading.** A line under the values says whether it is still reading the light, the camera does not report its exposure, or nothing is coming from the camera. If a camera cannot meter a single spot, the Meter says so and goes back to the whole scene.

- **Exporting the whole film log shares a file.** You now get `dorkroom-film-log.json` in the share sheet instead of a long piece of text.

- **Settings shows the real app version.** It read a hand-kept number that had fallen months behind (2026.7.3); it now follows the app's release version.
- **Search keeps to the film maker you name.** "foma xtol" or "ilford xtol 1600" now lists that maker's films to choose from, with only their recipes, instead of picking one film or showing every maker's. If just one of its films has a recipe, you get that time, marked as a guess at the film. If none do, Search says so and still lists the developer's recipes for other makers' films. (#696)
- **"Frame" on the app's screens, and big text holds together.** Adding or editing a frame, deleting a roll and the Film Log tile now say "frame" instead of "shot". A count stays with its unit ("2 frames" no longer splits across lines), frame rows stack at the largest text sizes so their text keeps the full width, the roll page's progress marks grow with the text, and the Settings links and the holder field read properly in VoiceOver. (#732)
- **Tap Search again to type.** At the top of Search, tap the Search tab again to put the cursor in the search box and bring up the keyboard, so a double tap on Search from any other tab lands ready to type. When Search is scrolled down, the first tap goes back to the top. With Settings open, the tap goes back to Search first, as before. When the tab bar shrinks on a long list, Search stays one tap away as its own button. (#732)
- **Flat cards and one set of buttons across the app.** Home and Search, recipes, the forms, the Process Timer, the Negative Inverter's start screen and the calculators' results use plain panels instead of glass. Glass is left for the header, tab bar and Meter controls, and for the panels that sit over a photo or drawing in the stage tools and the Negative Inverter's editor. Warnings keep an amber outline and mark (a red outline in Safelight mode). The remaining grey buttons (Add camera, Add lens, Delete, Share result, Edit stages and the rest) now look and behave like the others. Roll rows in Search show the same status pill as the Film Log, and the Meter's roll pill and Search say "frames" instead of "shots". On a roll's map, each frame in the list leads with its exposure and place, such as "f/8 · 1/125 · Mission", with the coordinates underneath, as one list. (#732)
- **Flatter hubs and a grouped Settings.** The tool tiles and roll cards on Shoot, Develop and Print are plain panels instead of glass, and a hub with an odd number of tools no longer leaves an empty corner: the last tool spans the row. The rolls on each hub are one list, say "frames" like the Film Log, and Recent negatives show "Developed Nov 13" when a roll has no recipe instead of "0 shots". When a hub has nothing to show, one quiet line says so: "No roll in the camera." with a New roll button on Shoot, "Nothing waiting to be developed." on Develop and "No developed rolls yet." on Print (with a To develop link when rolls are waiting). Settings is four grouped lists (Units, Camera and timer, Safelight, About) with a note under each. (#732)
- **Logging a frame leads with the reading.** The sheet that opens after the Meter's shutter, or from Save to roll, now shows the frame number and the aperture and shutter in large type at the top, with the roll, camera and EI on one line underneath and the photo beside them. Your lenses for that camera are a row of buttons to tap, with the last one you used already picked, and Place is one row you tap to edit. There is one Log frame button at the bottom instead of two Logs; it waits while a location is being found, and the line above it says why. Pull the sheet up for Add location, notes and More options. (#732)
- **A roll's page that reads like a roll.** The seven buttons above your frames are gone. A summary at the top shows the camera, EI (with any push or pull) and film type, when the roll was started and how many days it has been in the camera, and when it was shot and developed. A track shows where the roll is (In camera, Shot, Developed) with one button for the next step, Mark as shot or Mark as developed. A developed roll shows its recipe, dilution, temperature and time in one line. When frames have a location, a small drawn map with a dot per spot opens the roll's map. While the roll is in the camera, Open Meter opens the Meter logging to this roll, and Back brings you here. Add frame is the + at the top right, and Edit roll, Show map, Share (Export CSV, Export GPX) and Delete roll are in the More menu next to it. Frames are one list with the frame number on the left like a negative's edge number, the photo only when there is one, the aperture and shutter, then the lens and place and the first line of your notes, and small marks for a location and a frame logged from the Meter. Touch and hold a frame to edit it, view its photo or show the roll's map. (#732)
- **A calmer Film Log.** New roll is the + at the top right, and Cameras & lenses and Export all data are in the More menu next to it, so your rolls show on first load. The filters come first. Once you have three rolls, one line under them reads like "2026: 9 rolls, 23 frames. All time, most shot: HP5 Plus; most used camera: FM2." Rolls sit in one list, each with its camera, EI and frame count, a small In camera, Shot or Developed tag and the date it started. With no rolls yet, the screen explains how a roll moves from Shoot to Develop and Print, offers New roll and tells you to add your cameras first if you have none; a filter with nothing in it says so and offers Show all rolls. (#732)
- **Titles shrink as you scroll.** The big title at the top of the Shoot, Develop and Print screens, the Film Log, a roll, Recipes, a recipe, the Process Timer and the film log forms now shrinks into the bar as you scroll down and grows back at the top, like other iPhone apps. (#732)
- **New words for where a roll is.** A roll in the camera is now "In camera" (was Active), and a roll waiting to be developed is "Shot" (was Finished), in the roll list, the roll form, Search and the Meter's roll picker. Developed stays the same. (#719)
- **Settings moved to the Search tab.** There is now one Settings screen, moved here from More and opened from the gear button beside the search box on Home. Back returns to Home. (#719)
- **Back by swipe starts at the left edge.** On the Meter, Inverter, Border, Mat Cut and Resize, a sideways drag on the screen no longer goes back; swipe from the left edge of the screen instead. (#712)
- **Pinned tabs and Edit Tabs are gone.** The Shoot, Develop and Print tabs put every tool within two taps, so there is nothing left to pin. Tools you had pinned, and everything that was in More except Settings, now live on their phase's hub. Your home-screen shortcuts and links keep working. (#712)
- **Three colours instead of nine.** Shoot is yellow, Develop is teal and Print is rose, and each screen's backdrop has one soft glow in its phase colour (a neutral one on Search and Settings) in place of the old three glows and film grain. The selected tab takes the same colour. (#712)
- **The answer comes first on five calculators.** Exposure, Reciprocity, Camera Exposure, Lenses and Resize keep the result in large type at the top of the screen. It stays put while you scroll and while the keyboard is up, and updates as you change a value. (#712)
- **Scrub numbers instead of typing them.** On Exposure, Reciprocity, Lenses and Resize the inputs sit in grouped lists. Drag sideways on a number to change it, or tap the row to type an exact value. A ruler under each number shows the values around it, with labels. Dragging right lowers the value, like sliding a ruler under a fixed mark. The step grows as times and focal lengths get longer.
- **Exposure stop ladder.** The stop presets, the +/- buttons and the custom stops box are replaced by a row of five times, a third, half or whole stop apart, that you tap to choose. The Stops row above it still takes an exact value. Times are disabled when they would round to 0 or fall outside the ±5 stop range.
- **Camera Exposure** keeps its pickers; only its result moved to the top.
- Numbers on the meter now use a rounded typeface.
- **Border, Mat Cut and Resize keep the drawing still.** The preview now fills the screen and stays put while you adjust: the controls live in a panel over the bottom that shows the main controls and pulls up (or taps open) to show the rest, always leaving part of the drawing in view. On Border and Mat Cut the blade readings and border sizes sit on the edges they describe, and you can drag an edge to change it: any edge of the Border image sets the minimum border, dragging inside it moves the print when offsets are on, and each Mat Cut window edge sets its own border. Resize keeps its answer on top with the original and new sizes labelled on the drawing. (#712)
- **Home opens the app and is the Search tab.** It is the last tab, labelled Search, and the app still opens on it. The Border calculator no longer opens at launch: find it from Search, from the Print tab, or from the Border shortcut. (#528)

### Fixed

- **Blade readings match the print in Border.** With a horizontal offset, the left and right blade readings were swapped compared with the drawing. They now follow the print as drawn, and portrait paper that is smaller than its easel slot is corrected the same way. If you wrote down readings for a print like that, set them again. (#807)

- **Calculator fields no longer guess at a typo.** Reciprocity does not use part of a time such as "1m30", "-30s" or "30s 30s", and shows the seconds of times over an hour. A dilution with no developer in it, such as 0+10, gives no mixing amounts, and Mat Cut refuses a negative reveal written as a decimal, as it did for a fraction.

- **Photos and roll titles in the Film Log say what is wrong instead of showing nothing.** A photo that is no longer on the device says so, a photo that cannot be added tells you why it may have failed, and a roll with no name or film is called "Roll".

- **Editing a roll or frame keeps its holder or back after you delete the camera.**

- **Forms no longer close as if they saved when they could not.** If a newer version of Dorkroom saved your film log, the roll, frame, camera, lens and film forms stay open and say that the app needs an update. Deleting, marking a roll shot or developed, and Save to roll say the same.

- **Deleting one roll or frame deletes only that one.** If a faulty copy left two with the same identity, both used to go. A photo that another frame still uses is kept.

- **Nothing in your film log is dropped because one value is damaged.** A location, development record or other detail the app cannot read no longer disappears when you save something else, and one damaged frame no longer hides its whole roll. If anything cannot be read, Settings says how many records it is and lets you share them.

- **Changing the text size while the app is open keeps text whole.** Values on the Meter no longer go blank, and tool tiles and buttons on Shoot, Develop and Print are no longer clipped until you reopen the app. (#761)

- **The recipe list reads out the dilution.** VoiceOver now says it after the developer, so two recipes that differ only by dilution no longer sound the same. (#787)

- **The Volume Mixer says stock for powder developers.** Under a D-76 1+1 mix it now reads "1 part stock + 1 part water" instead of calling the stock solution concentrate. (#786)

- **A recipe opened without a connection no longer spins forever.** If recipes have never loaded and cannot be fetched, a recipe's own page now says so and offers Retry, as the recipe list does. (#783)

- **Deleting a camera or lens no longer erases its name from your rolls.** Rolls and frames that used it keep the name on their pages, in Search, in widgets and in every export, and you can still edit them. Rolls whose camera you deleted in an earlier version still say "Unknown camera". (#540)

- **The Calculate Reciprocity action in Shortcuts works.** Choose your film and the seconds you metered, and it opens Reciprocity with the corrected time worked out. Before, it only said it was coming soon. (#539)
- **Screen readers can use more of the app.** You can jump between sections by heading, the Meter's camera preview, search fields and frame photos have names, the reciprocity chart can be read and moved step by step, and the negative inverter's "See the negative" works with a double tap. Pop-ups keep the reader inside them and close with the usual gesture or Back. On Android, a field you type in is read with its name and what you typed, and screen titles grow with your text size.

- **No made-up settings in your film log.** Logging a frame from the Meter before it had a reading stored a shutter speed or aperture nobody measured. That value is now left empty.

- **The camera is asked for once.** Opening the Meter again after you said no no longer brings the permission question straight back; use Allow camera when you are ready. The screens also no longer flash "no camera" while the phone is finding its cameras.

- **Sharing a positive no longer leaves the editor stuck.** Choosing an app in the share sheet and then cancelling could leave the negative inverter busy.

- **Recipes stay on your phone in the darkroom.** Once films, developers and recipes have loaded, they stay available offline for as long as you have the app, however many times you open it without signal and however long it has been since the last time. Before, opening the app offline could replace the recipe list with "Couldn't load recipes", empty it and the film picker at the next launch, or clear everything after a week. Dorkroom still updates the lists when it can. After installing this update, open Recipes once with a connection. (#534)
- **A dilution with a name but no ratio no longer reads as Stock.** Recipes now show the name, such as "Dilution B", and the Volume Mixer gives no amounts for it, instead of telling you to pour undiluted developer. (fixes #785)
- **Shutter speeds just under a second read as times.** A speed such as 0.8 seconds shows as 0.8", not 1/1.
- **Large text sizes fit.** At the largest text sizes, choices such as Imperial and Metric stack instead of breaking inside a word, the Exposure ladder becomes a list so every time can be read, and the answer at the top of a calculator no longer takes over half the screen. Typed text also sits in the middle of its field at every size. (#544)
- **Searching a long list starts at the top.** Typing in the film, brand, mount or developer list now shows the best matches even if you had scrolled down first. (#762)
- **Small things tidied up.** The roll form is titled "New roll" or "Edit roll", recipe makers are written their own way ("CineStill"), a one-stop push reads "+1 stop", and the timer shows Celsius first like the rest of the app. Reciprocity highlights the preset time you picked. Fields that take a minus sign or a fraction open on the number keyboard. The roll in your camera lines up with the tiles below it, and the gaps in a roll's progress line are even.
- **Sheets stay on screen while you type.** Searching for a film no longer pushes the search box and the Done button off the top of the screen, and the field you are typing in when you add a camera, lens or film scrolls into view instead of sitting behind the keyboard. The brand and mount lists stay inside their sheet, and the empty band at the bottom of sheets is gone. (#319)
- **The Meter stays readable over bright scenes.** The buttons and the readout over the camera have darker backing and brighter labels, so they no longer wash out when you point at a window, a white wall or a sheet of paper. The EI button keeps showing your roll's EI when you unlock it, instead of changing to "ISO", and the message about unlocking it points to the right corner. Large text sizes no longer push the readout into the shutter button, and the Aperture label stays on one line.
- **The Meter's settings work with VoiceOver.** Aperture, shutter and ISO are each one control you swipe up or down to change. VoiceOver reads whether the value is calculated and how many stops over or under it is, stops at the ends of the range, and offers Custom ISO as an action. Short messages in the Meter and the Negative Inverter are now spoken.
- **VoiceOver reads the answer when it changes.** Change an input in Exposure, Resize, Reciprocity, Border, Mat Cut, Lenses, Camera Exposure or the recipe volume mixer, or type a question on Home, and the new result is spoken once you pause, for example "New time 14.2 seconds". The Process Timer speaks each new stage, when to agitate and when it is finished. Nothing is spoken while the inputs do not add up, when a screen opens, or for a screen you are not looking at. (#544)
- **More rows fit at the largest text sizes.** The artwork size fields in Mat Cut stack, and steppers, result rows, border sliders and picker choices grow or wrap instead of being cut off. (#544)
- **The Meter's camera prompt has a button that works.** After camera access was turned off, "Allow camera" did nothing. The Meter now offers Open Settings instead.
- **Hubs and other screens no longer open with their first row hidden after you type somewhere else.** Typing in a form or search could leave the Shoot, Develop or Print screen, Home or another screen you had open scrolled up, with its first row under the title. Opening Settings from Search while typing no longer hides its Units row either. (#732)
- **Editing a shot with no lens or back keeps it that way.** It no longer fills in the roll's last-used lens or back, or an f/8 aperture and 1/125 shutter a shot never had. (#719)
- **The Meter's shutter button shows its outer ring.** The ring was missing. (#712)
- **Holding + or − on a stepper keeps changing the value.** It used to move once while the haptic kept ticking. Holding now steps repeatedly, and stops at the end of the range. This covers the volume mixer, the Process Timer preset editor and the film log's frame number. (fixes #317)
- **One unreadable record no longer erases the rest of the film log.** If a single roll, camera, lens, custom film or timer preset couldn't be read, the whole list showed as empty, and the next change saved that empty list over everything. Readable records now load as usual, and anything unreadable is kept aside on the device instead of being deleted. (fixes #532)
- **Mat measurements read the way you write them.** `3-1/2`, `3 1/2"` (including the curly quote the keyboard types), `3 1/2 in`, `3½` and `3 ½` are now 3.5 instead of being cut down to 3. A border or reveal with anything else left over, such as `3abc`, now shows the "Check inputs" message instead of quietly using the leading number or no reveal. (fixes #340)
- **A third of a stop is exact in the Stops tool.** A third of a stop was worked out as 0.33, so 12s +1/3 gave 15.08s instead of 15.12s. Thirds and two-thirds are now exact, whether stepped or typed, three +1/3 steps add exactly one stop, and the multiplier reads ×1.260. (fixes #551)
- **Timer preset seconds step down past a whole minute.** In the preset editor, pressing − on the seconds at 2:00 now gives 1:55 instead of staying at 2:00.
- **Small developer amounts are precise.** The Volume Mixer rounded to a whole ml or a tenth of a fl oz, so 1+100 in 16.9 fl oz read 0.2 fl oz of developer when it should be 0.167. Small amounts now keep their decimals, and fl oz amounts also show ml. (#766)
- **A recipe with an unknown dilution no longer reads as Stock.** If a recipe points at a dilution its developer no longer lists, the recipe list, the recipe and the Volume Mixer now say the dilution is not known, instead of telling you to pour undiluted developer. The Stock filter leaves it out too. (#767)
- **Newly added films and developers show up.** Films and developers added without a description were silently left out of every list and picker, which hid 61 films and 81 developers. They now appear.

## [2026.10.30]

### Changed

- **Calculator inputs are saved through an explicit storage adapter.** Mat, lens, camera exposure and border settings already persisted through a localStorage shim over the app's MMKV store; they now use an MMKV adapter over the same store, so values saved by earlier versions carry over. (#504, fixes #285)
- **Border warnings are derived from your inputs rather than stored.** They still appear about a quarter second after you stop adjusting, and now clear immediately when you tap "Reset to defaults". (#505, fixes #448)

### Fixed

- **Film log names and notes keep accents and emoji.** Lens, camera, film, roll and shot fields share the web app's text cleanup, which stripped accented letters and some ordinary words. They are now saved as typed. (#521, fixes #513)

## [2026.10.29]

### Fixed

- **Mat "Best fit borders" no longer trips its own mismatch warning.** Best fit rounded each border on its own, so the window could miss the reveal and the app flagged its own suggestion. It now splits each pair of borders on the 1/16" grid so the window is exact, and the "Proposed" preview matches what gets applied. (#442, fixes #341)
- **Resize no longer reports an aspect-ratio mismatch for sizes that only differ by rounding.** Ratios within 0.5% now count as matching; genuinely different papers still warn. The border calculator's custom-paper warning also shows the inch mark on the paper size. (#445, fixes #343)
- **VoiceOver reads each stepper as one labeled control.** Steppers used to read as an unnamed "Decrease, button / Increase, button" pair. Each now announces its field name and value (for example "Stage 1 minutes, 6, adjustable") and changes with a swipe up or down. This covers the Process Timer preset editor, Exposure, the film log's frame number and the volume mixer. (#416, fixes #321)
- **The timer's temperature field accepts decimals.** Typing a decimal point (or comma) in a preset's temperature was dropped, so values like 68.5 couldn't be entered. The field now uses the decimal keyboard. (#397, fixes #320)
- **Recipe filters match the web.** The ISO filter is kept when you pick or clear a film, and the developer type filter is cleared and hidden once you pick a developer. (#421, fixes #375; #365, fixes #325)

## [2026.09.22]

### Fixed

- **Numbers typed with a decimal comma are read correctly.** In regions that use a comma as the decimal separator (Germany, France, Brazil and others), the number keyboard types "," and the calculators dropped everything after it: an exposure time of `12,5` s was treated as 12, and a custom reciprocity factor of `1,3` as 1, so results were silently wrong. Exposure, Resize, Reciprocity, Mat, the volume mixer, the custom ISO sheet and the film log's lens, film and roll forms now accept either separator. Input that mixes both, like `1,234.5`, is rejected rather than guessed. (#362, fixes #318)

## [2026.09.17]

### Fixed

- **Coming-soon tools can no longer take a tab-bar slot.** Lenses and Camera Exposure are still stubs, but the tool registry treated them like working tools: they were offered in Edit Tabs, where they could occupy one of the two customisable slots, and the More list showed them with the same row and chevron as everything else. They are now flagged `comingSoon`, a single `isPinnable()` helper keeps that and the existing `pinnable` opt-out from drifting, and in More they render dimmed with a "Coming soon" trailing label that VoiceOver reads as "Lenses: Coming soon". An existing pin on either tool is dropped on the next read. (#310, fixes #259)

## [2026.09.04]

### Changed

- **The licensing blocker on App Store distribution is cleared.** Under plain AGPLv3 this app could not lawfully ship to the App Store at all. Apple conditions distribution on end users accepting terms that restrict rights the license grants — limits on how many devices an app may be installed on, and DRM applied to the delivered binary — and AGPLv3 section 12 says that when you cannot satisfy the license and other pertinent obligations simultaneously, you may not convey the work. That is not a theoretical reading: it is what got VLC pulled from the App Store in 2011, and it applied here the moment this app targeted a store. The repo now grants an additional permission under section 7 ([`LICENSE-EXCEPTION`](../../LICENSE-EXCEPTION)) waiving only the conditions that collide with store terms (section 6 Installation Information, section 10 further restrictions, section 12 conflicting obligations), and only to the extent the store makes compliance impossible. It changes nothing about how the app is built or what it does.
- **The exception waives no copyleft and no source obligation.** A modified build of this app distributed through any store is still AGPLv3 and still owes its Corresponding Source to the people who receive it. The permission is granted to everyone rather than reserved to this project, and section 7 lets any recipient remove it again.
- **`index.js` carries the section 7 notice.** Section 7 requires added terms to be pointed to from the relevant source files, so the app's entry point names the exception and where to find it. `@dorkroom/logic`, which this app embeds, carries the same notice; `@dorkroom/api`, which it also embeds, is now MIT-licensed and carries an SPDX MIT header instead. Comment-only changes, no runtime effect.
- The App Store version string in `app.json` is untouched. It tracks shipped store releases, not repo pushes, and this change does not warrant a submission on its own.

## [2026.08.17]

### Changed

- **Upgraded to Expo SDK 57** in one deliberate pass (`expo install expo@^57 --fix`), replacing a mixed state in which individual `expo-*` packages had been bumped across an SDK boundary while `expo` itself stayed on `^56` — which left duplicate native modules installed and `expo-doctor` failing 3 checks. It now reports 20/20. React Native moves to 0.86.2.
- **Several native modules moved *back down* to the versions the SDK supports.** Dependabot had pushed them past the compatible set: `react-native-gesture-handler` 3.1.0 → 2.32.0, `react-native-worklets` 0.11.3 → 0.10.1, `@shopify/react-native-skia` 2.6.9 → 2.6.2, `react-native-svg` 15.15.5 → 15.15.4. Dependabot no longer proposes updates for Expo SDK-managed packages, so this should not recur.
- **`react`/`react-dom` return to 19.2.7, matching the repo root.** This reverses the 19.2.3 pin added in [2026.07.04] — that pin was necessary under React Native 0.85.3, which vendored a renderer hard-tied to 19.2.3 and crashed with "Incompatible React versions" on any mismatch. React Native 0.86.x declares `peerDependencies.react: "^19.2.3"` and no longer carries that assertion, so the two versions are compatible again. Realigning removes a nested duplicate React, which had quietly promoted `metro.config.js`'s single-instance guard from inert safety net to load-bearing. `react` is listed in `expo.install.exclude` because the SDK pins 19.2.3, and a patch-level deviation is far safer than two React copies.

## [2026.08.11]

### Fixed

- **App no longer trap-crashes at launch when built with Xcode 27 / the iOS 27 SDK.** UIKit kills apps linked against the iOS 27 SDK that have not adopted the UIScene lifecycle (`EXC_BREAKPOINT` in `__UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`, [Apple TN3187](https://developer.apple.com/documentation/technotes/tn3187-migrating-to-the-uikit-scene-based-life-cycle)) — before any JS loads, so it presents as an instant launch crash with no red box. iOS 26 only warned; iOS 27 made it fatal, which is why this appears now without any app change. Expo's prebuild template has not adopted scenes yet ([expo/expo#46664](https://github.com/expo/expo/issues/46664), blocked upstream on [facebook/react-native#54739](https://github.com/facebook/react-native/issues/54739)), so a local config plugin (`plugins/with-ios-scene-lifecycle`) injects a `UIApplicationSceneManifest` into `Info.plist` and patches the generated `AppDelegate.swift` with a `SceneDelegate` that starts React Native from the connected scene and forwards deep links, universal links, home-screen quick actions, and app life-cycle events back to the Expo app-delegate subscribers — so `expo-dev-launcher` and `expo-quick-actions` keep working. Remove the plugin once the Expo SDK ships a scene-based template; its patch anchors throw loudly if the template changes, so a future SDK bump fails prebuild rather than silently regressing.

## [2026.07.04]

### Fixed

- **App no longer crashes on launch with "Incompatible React versions".** A repo-wide bump of `react`/`react-dom` to `19.2.7` also moved the mobile app off the version React Native 0.85.3 vendors its renderer at (`19.2.3`), so `react` and `react-native-renderer` no longer matched. The mobile app is pinned back to `react`/`react-dom` `19.2.3` (the web app stays on `19.2.7`); the divergence reactivates the app-local React pin already present in `metro.config.js`, so every importer — including React Native and the source-bundled `@dorkroom/*` packages — resolves the single `19.2.3` copy the renderer expects.

## [2026.07.03]

### Added

- **Film/developer-first recipe browsing** — the Recipes list now shows always-visible Film and Developer selectors directly under the search bar (one tap to the picker, one tap to clear via an inline "X"), instead of burying the two most important selections as unstyled rows inside the filters sheet. The sheet is now a focused "Sort & filter" surface for sort order, dilution, ISO/push-pull, developer type, and tag, with a live "N recipes match" count and a "Reset sort & filters" action scoped to those secondary filters (film/developer selection and search are untouched by it). A no-results empty state now offers a "Clear all filters" recovery action instead of a dead end.

- The app now sends a per-install identity (`X-Client-Id`) with every request to the shared public API. Previously every install shared one global rate-limit budget on the embedded free-tier key; the server now applies rate limits per device instead, so heavy use on one phone no longer affects others. The id is generated once and persisted locally (MMKV); it is not a secret and not a tracking identifier — a reinstall mints a new one.
- **Development Recipes** — a new permanent "Recipes" tab lets you browse film-development recipes from the Dorkroom API (searchable, with a filters sheet); a recipe's detail screen shows dev time/temp/agitation and links to "Start Process Timer".
- **Multi-stage film-processing timer** — a countdown timer (develop → stop → fix → wash → custom stages) that a recipe's "Start Process Timer" prefills from its time/temp/agitation, with pause/resume/skip controls and per-stage progress; also reachable as a standalone timer.
- **Agitation patterns** — the timer now knows each stage's agitation pattern (Ilford, Kodak, stand, semi-stand, continuous, or a fully custom schedule) and shows a live "Agitate" indicator with haptic cues at window start/end; presets prefilled from a recipe infer their pattern from the recipe's agitation method or source tag, and every stage's pattern is editable in the preset editor. The recipe detail screen's Agitation row now shows the derived schedule instead of the raw API field.
- **Live film database** — the app now fetches films, developers, and development combinations from the Dorkroom API (`api.dorkroom.art`) instead of a hardcoded stub. The Film Log's film picker shows the full film catalog (still merging your custom stocks on top), with loading and retry states and graceful offline fallback. Successful API responses are cached to disk (MMKV) and rehydrated on launch, so the catalog (and Recipes) still render from the persisted cache when offline.
- The Process Timer screen now stays awake while a run is active — the screen no longer auto-locks while the timer is running or paused, so a countdown mid-develop won't be interrupted by the system idle timeout.
- The AGITATE indicator now pulses while an agitation window is active (honors Reduce Motion); total time remaining with a finishes-at estimate and next-stage preview on the Process Timer; stage list shows each stage's agitation schedule.

### Changed

- **Bounded accent system** — each calculator now carries its signature color (exposure blue, resize teal, reciprocity amber, recipes green) through its selection controls, not just its results card; benign view toggles (Border's "Hide blades"/"Hide readings") and sheet dismiss actions are now neutral instead of brand rose, and the roll status label reads as metadata instead of an action. Rose stays reserved for buttons that commit or create, plus destructive text and links.
- The resize calculator now defaults to **landscape** print sizes — original 6×4 (was 4×6) and target 9×6 (was 6×9).
- Removed the stubbed film-stock list; the catalog is now sourced from the live API and mapped into the Film Log's lighter `FilmStock` shape.
- **Pinned tool slots reduced from 3 to 2** — the native tab bar holds at most 5 items; with Film Log, Recipes, and More now permanent, only 2 slots remain for user-pinned tools. Existing users with 3 pinned tools will have the 3rd truncated.
- **Recipe detail layout** — removed the film title duplicated below the native nav header, folded the recipe's source tag into a labeled "Source" row instead of a stray tag pill, moved "Start Process Timer" up so it renders right after the key facts, and made the Volume Mixer collapsible (collapsed by default) so the primary action fits within roughly one screen.
- **Recipe list cards now match the web table's indicators.** Official-source tags render as colored "Official <Brand> Recipe" check pills (previously a neutral gray pill); the ISO value now carries the push/pull arrow and delta inline, and the floating push/pull badge — which read as randomly positioned next to the film title — is gone; non-standard temperatures get a flame (hotter) or snowflake (colder) tint.
- **App version now follows CalVer**, matching the rest of the app (Settings previously showed a permanent, hardcoded "v1.0.0").
- Camera and lens forms' sheet header action is now labelled "Cancel" instead of "Done" — it discards, so it no longer reads as a second, competing save button next to the sheet's own "Add/Save camera" (or lens) button.
- The Film Log's "Export JSON" button is now labelled "Export data".
- Border calculator's minimum-border slider now shows its min/max range as endpoint labels.
- Unnamed film roll rows no longer repeat the film stock name in both the title and subtitle; the roll's started date is now shown alongside the shot count.
- Raised the contrast of the picker-field dropdown caret (film/lens/format selects, reciprocity's film picker) from `white/40`–`white/50` to `white/70` so the field no longer reads as disabled/read-only.
- The Lens field on the Add/Edit shot screen now shows a static "No saved lenses — add one under Cameras & lenses" hint instead of an empty, dead-end picker sheet when no lenses are saved.
- **The Film Log's film picker is now searchable and grouped by brand.** With the live catalog's hundreds of stocks, the old flat, unsearched 360pt list was unusable; the Film field now opens a search box plus a brand-grouped, virtualized list (your custom stocks pinned in a leading "Your films" section), with the last row no longer clipped.

### Fixed

- **Recipe list search and pickers are now punctuation-insensitive.** Searching "tri x" or "d 76" previously found nothing because the query had to match the film/developer name's exact punctuation; matching now normalizes punctuation and whitespace on both sides, so "Tri-X" and "D-76" are found regardless of how the hyphen/space is typed.
- **The Recipes filters sheet's Film/Developer pickers no longer opened as a modal stacked on top of another modal.** The film and developer picker sheets are now nested inside the filters `BottomSheet` (rather than presented as siblings), and closing the sheet resets any open picker instead of leaving it stranded.
- **Recipe detail always showed "Standard" agitation.** The Agitation row read a field the API client hardcodes to `null`; it now reads the API's actual `agitation_method` value (e.g. "Intermittent", "Stand") and falls back to "Standard" only when it's genuinely absent.
- **Deep links to filtered-out recipes showed "Recipe not found."** The recipe detail screen looked up its recipe in the currently-filtered list, so a `dorkroom://development/recipe/<uuid>` link to a valid recipe excluded by the active filters failed; it now searches the full, unfiltered combination list.
- **Deep links and quick actions now open unpinned tools.** Opening a `dorkroom://` link or a home-screen quick action for a tool that isn't currently pinned to the tab bar (e.g. Exposure or Reciprocity, unpinned by default since the pin cap dropped to 2) previously did nothing — the app just stayed on the current screen, because a native tab route is only reachable while its trigger is rendered. Incoming tool paths are now resolved against the current pin state and redirected to the tool's always-available More-stack screen when needed; all four quick actions now point there directly.
- **Film Log tool icon** — the More list previously fell back to a generic circle for Film Log (the icon map had no `film` entry, while the tab bar showed the correct film-strip icon); now both surfaces agree.
- **Camera permission is no longer requested at app launch.** The Meter screen now requests camera permission only while its tab is focused, instead of firing on first mount — previously the permission dialog could appear over the Border screen before the user ever opened Meter.
- **Edit Tabs now explains its at-capacity state** — when the tab bar is full, the dimmed "More tools" rows now show a "Tab bar is full — remove a tool to add another" hint instead of silently doing nothing when tapped.
- **Form screens no longer draw content through the navigation title while typing.** The More, Film Log, and Recipes stacks' large-title headers stayed fully transparent once content scrolled beneath them (e.g. focusing a keyboard field), so field labels and list rows drew straight through the title text. The header now stays on a blurred background at all times, so scrolled content is always occluded instead of double-drawn.
- **Editing an old roll no longer loses its film name.** Saving a roll whose `filmStockId` no longer resolves in the current catalog (e.g. a stub-era id, or an empty offline cache) used to silently blank out its stored film-name snapshot; the save path now keeps the roll's existing name when its film id is unresolved and unchanged.
- **Sort & filter options now respond instantly.** Changing sort/filters previously stalled the app for seconds per tap (per-comparison catalog scans while re-sorting ~1000 recipes), which read as taps doing nothing. The Recipes list's card re-render is now deferred (React's `useDeferredValue`) so filter/sort taps — including inside the Sort & filter sheet — commit immediately while the up-to-~1020-card list re-render happens in the background; the list is also tuned (smaller `windowSize`/batch sizes, `removeClippedSubviews`) to shrink the total render work per change.

## [2026.06.26]

### Added

- **Meter settings drawer** — a gear (top-left) opens a sheet for meter-only settings; **calibration** moved here from the always-on top-right stepper.
- **Standalone meter** — a "Link to film log" toggle disables all film-log integration (roll pill, EI lock, log-to-roll shutter) for a clean viewfinder with a freely-scrubbable ISO. Defaults on when you have rolls, off when the film log is empty.
- **Metering-mode label** — the readout names the active exposure priority ("Aperture priority" / "Shutter priority"), and the Matrix/Spot toggle now uses icons.

### Changed

- **Live scrubbing** — dragging a dial updates its value and the dependent solved value/EV in real time as the finger moves, instead of only on release.
- **Readout typeface** — switched from Menlo to the system font (San Francisco) with tabular figures; apertures render with the florin glyph (ƒ).
- **Readout affordances** — moved the drag hint out of the digits so extreme values (ƒ/64, 1/4000) no longer crowd; dropped the redundant aperture/shutter lock icons (the priority label covers them) and kept only the ISO lock, now larger with a light-red cell highlight.
- **Bottom layout** — moved the Matrix/Spot toggle to the bottom-right and brought the capture button down, closer to the readout.

### Fixed

- **ISO "Custom" no longer opens mid-scrub** — the custom-entry sheet appears only when you release on "Custom", not the instant you scroll over it.

## [2026.06.24]

### Added

- **Film Log photos** — the light meter's shutter button captures a reference photo and attaches it to the logged shot via a quick-confirm sheet; manual shots can import a photo from the library. Photos are stored in-app (deleted with the shot/roll), shown as thumbnails with a full-screen viewer, and **saved in black & white when the roll is B&W**. Optional setting to also save meter photos to the iOS Photos library (default off).

### Changed

- **Light meter UI pass** — reworked the meter screen toward the iOS Camera look. The top controls (ISO/EI lock, roll picker, calibration) are now unified, larger "glass" pills with SF Symbol icons, the roll picker aligned under the lock, and the engaged ISO lock reading yellow. The capture button is bigger with a wider, thinner ring and a clear gap to the core, and it hides while a dial is being scrubbed. Tightened the gap between the readout and the tab bar. Replaced the floating value wheel with a flat horizontal tick ruler (drag right **or** up = brighter — a vertical swipe scrubs it too) that loops infinitely with a small gap at the seam, has a yellow center window, and keeps the "Custom" ISO entry. Custom ISO entry is now a centered pop-up that raises the keyboard immediately.
- **Light meter control polish** — tightened the glass readout layout so instrument positions stay fixed as values change, reduced the calibration control, stacked EI/roll controls beneath it, and added a tap hint so brief taps explain that aperture, shutter, and ISO values are selected by holding and dragging.

### Fixed

- **Meter ISO lock now follows the selected roll.** With more than one active roll, the ISO lock pinned to the first active roll's EI instead of the roll shown in the meter's roll pill — so metering for, say, Portra 160 could stick the ISO at another active roll's speed. It now locks to the EI of the roll the meter is logging to.

## [2026.06.23]

### Added

- **Film Log** — a film roll tracker (new "Film Log" tool/tab). Catalog shots on rolls (camera, film stock, B&W/color/slide, ISO/aperture/shutter, lens, and holder/back for 4×5 & multi-back bodies), keep a saved list of cameras and lenses, and export the whole log as JSON via the share sheet. Works standalone (manual entry) and from the light meter: a new "＋ Log" button on the Meter screen prefills a shot with the current metered settings. Rolls/cameras/lenses persist locally (MMKV) and validate through Zod on read. Details:
  - Lenses accept a free-form **max aperture** (e.g. f/2.5, f/1.7), not just full/half stops.
  - A roll is rated at a single **ISO / EI** (box speed by default, raise/lower to push/pull) that all its shots inherit. The light meter's ISO can **lock to the active roll's EI** (default on, tap to unlock); logging a reading metered at a different ISO shows a mismatch warning on the new-shot screen.
  - Film picker uses a stubbed stock list pending the mobile film-database integration, and you can **add your own film stock** when it isn't listed; custom stocks persist in their own list and will merge on top of the real database once it's wired in.
  - Photo capture, databack-style imprinting, and Lightroom export are planned follow-ups.
- Lucide icons across the navigation — shared with the web app — on the More/Edit rows and the native tab bar (generated PNG assets via `scripts/generate-tab-icons.mjs`).

### Changed

- More page redesigned as inset glass cards, searchable.
- Tab-bar customization now uses hold-to-drag reordering (replacing up/down buttons).
- `@dorkroom/mobile` React Doctor score raised to 100/100.
- Upgraded to **Expo SDK 56** (React Native 0.85, React 19.2). Aligned every `expo-*` package and native module to the SDK, and migrated the breaking APIs: `react-native-mmkv` v4 (`new MMKV()` → `createMMKV()`, `delete` → `remove`), the `expo-router/unstable-native-tabs` namespaced `NativeTabs.Trigger.Icon`/`.Label` API, and the expo-router/React Navigation split (focus + theme hooks now import from `expo-router`; dropped the direct `@react-navigation/native` dependency).

## [2026.06.22]

### Added

- Native light meter screen ("Meter" tab): a full-screen camera preview that reads
  the scene's exposure value from the device's auto-exposure, with a center reticle
  and tap-to-spot-meter (locks the reading). The overlay solves camera settings
  against a chosen film ISO in aperture- or shutter-priority, flags out-of-range
  shutter speeds, and supports a persisted calibration offset. EV/solver/smoothing
  math is a pure, unit-tested module in `@dorkroom/logic`; the camera wiring uses
  `react-native-vision-camera`.
- Full native iOS border calculator screen — a visual print/border preview
  (light-grey paper, dark-grey image area, easel blades with the web-matched
  `#1b1b1d` color and drop shadow, and blade-reading labels) plus controls for
  aspect ratio, paper size, minimum border, landscape/ratio-flip, H/V offsets
  (with an "ignore min border" toggle), and blade/reading visibility, via a
  summary-row → bottom-sheet layout. Preview geometry, blade-reading
  positioning, and formatting are pure, unit-tested modules; sliders use
  `@react-native-community/slider`.
- iOS home screen quick actions: long-pressing the app icon now shows shortcuts
  that jump straight to the Light Meter, Border, Exposure, and Reciprocity pages.
- iOS Siri / Spotlight / Shortcuts-app support (App Intents): "Open Light Meter
  in Dorkroom" and the equivalent for Border, Exposure, and Reciprocity now work
  by voice, in Spotlight, and as Shortcuts-app actions. A "Calculate Reciprocity"
  action is present as a placeholder ("coming soon") ahead of functional
  calculator intents.
- A dedicated "Open Light Meter" Shortcuts/Siri action (separate from the generic
  open-page shortcuts) so the light meter can be assigned to the iPhone Action
  Button for one-press access.
- Gradient backdrop with film-grain overlay on every screen, ported from the web
  dark theme.
- Native share sheet, haptic steppers, and preset chips across the Exposure,
  Resize, and Reciprocity calculators. Share text includes the full inputs,
  multiplier/factor, and added exposure with percentage.
- Reciprocity: full film picker (14 stocks + custom factor), time presets, and an
  interactive SVG reciprocity curve — a compact inline preview that expands to a
  full-screen, drag-to-read chart with axes and grid, closed with an X.
- Resize: print-size and enlarger-height segmented controls for inch/cm unit
  switching, plus an aspect-ratio preview.
- Customizable bottom tab bar: pin up to 4 tools; reorder or swap them via a
  new "Edit Tabs" screen; the selection persists across restarts.
- New categorized, searchable "More" hub that lists every tool under five
  headings (Printing, Film, Camera, Reference, System) and is always reachable
  from the tab bar.
- New Settings screen with links to Edit Tabs, GitHub, and the newsletter, plus
  the running app version.
- Mat Cut, Lens Equivalency, and Camera Exposure added to the More hub as
  "coming soon" placeholders ahead of their full implementations.

### Changed

- Light meter: aperture / shutter / ISO are now adjusted by touch-and-hold and
  dragging up (brighter) or down (darker) directly on the readout, instead of
  tapping to open a separate picker. A floating wheel glides smoothly between the
  stops as you drag (with a haptic tick as each one crosses center) and wraps
  around at the ends (functionally infinite). The centered value is committed on
  release; releasing on a calculated setting locks it (flips aperture/shutter
  priority). The locked setting (priority + value) and ISO now persist across
  tab changes and app restarts.
- Force dark appearance app-wide (`Appearance.setColorScheme('dark')` +
  `userInterfaceStyle: "dark"`) so native glass surfaces render dark glass
  under a light system appearance instead of leaving light text on light cards.
- Rebuilt the Exposure, Resize, and Reciprocity screens to web feature parity:
  richer results rows (formula lines, multiplier, % change, contextual helpers)
  and removed the redundant in-page title headings.
- Reworked the bottom-sheet drawer backdrop: a full-screen scrim that fades in on
  the same timeline as the panel slide (no more backdrop scroll-up or scrim
  appearing ahead of the panel). The border calculator opts out of the scrim so
  the print preview stays visible while editing.

## [2026.06.21]

### Added

- iOS app scaffold (Expo Router, NativeWind v4, iOS 26 Liquid Glass) with
  native border, exposure, reciprocity, and resize calculators reusing
  `@dorkroom/logic` and `@dorkroom/api`.
- Local EAS build pipeline (`eas build --local`) that builds and installs a
  standalone iOS app on-device. Uses an App Store Connect API key for Apple
  auth (no 2FA), `react-native-nitro-modules` (MMKV 3.x peer), a Metro resolver
  that bundles `@dorkroom/*` from source with a single pinned React, a Hermes
  `Array.prototype.toSorted` polyfill, and an install hook that keeps NativeWind
  v4 on Tailwind v3 alongside the web app's Tailwind v4. See
  `apps/mobile/README.md`.
