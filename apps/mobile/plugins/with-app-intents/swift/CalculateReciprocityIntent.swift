import AppIntents
import UIKit

/// The films Dorkroom has a reciprocity figure for. The raw values are the ids
/// its links take and the names are the ones its picker shows, both from
/// `RECIPROCITY_FILM_TYPES` in @dorkroom/logic (tool-manifest.test.ts compares
/// them). `custom` is left out: it needs a factor, which is set in the app.
enum ReciprocityFilm: String, AppEnum {
    case triX = "tri-x"
    case tmax100 = "tmax100"
    case tmax400 = "tmax400"
    case hp5 = "hp5"
    case delta100 = "delta100"
    case delta400 = "delta400"
    case delta3200 = "delta3200"
    case fp4 = "fp4"
    case ortho = "ortho"
    case panf = "panf"
    case sfx = "sfx"
    case xp2 = "xp2"
    case kentmere100 = "kentmere100"
    case kentmere400 = "kentmere400"

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Film"

    static var caseDisplayRepresentations: [ReciprocityFilm: DisplayRepresentation] = [
        .triX: "Kodak Tri-X 400",
        .tmax100: "Kodak T-Max 100",
        .tmax400: "Kodak T-Max 400",
        .hp5: "Ilford HP5+",
        .delta100: "Ilford Delta 100",
        .delta400: "Ilford Delta 400",
        .delta3200: "Ilford Delta 3200",
        .fp4: "Ilford FP4+",
        .ortho: "Ilford Ortho+",
        .panf: "Ilford Pan F+",
        .sfx: "Ilford SFX",
        .xp2: "Ilford XP2",
        .kentmere100: "Kentmere 100",
        .kentmere400: "Kentmere 400",
    ]
}

/// "Calculate Reciprocity": opens the Reciprocity screen with the film and the
/// metered time filled in, so the app's own calculator gives the answer and
/// there is no second copy of the formula here.
struct CalculateReciprocityIntent: AppIntent {
    static var title: LocalizedStringResource = "Calculate Reciprocity"
    static var description = IntentDescription(
        "Correct a long exposure for your film. Opens Dorkroom with the film and metered time filled in and the corrected time worked out."
    )
    static var openAppWhenRun = true

    @Parameter(title: "Film")
    var film: ReciprocityFilm

    @Parameter(title: "Metered seconds")
    var meteredSeconds: Double

    /// Seconds as the app's time field reads them: plain digits with a dot,
    /// never an exponent, to a thousandth ("30s", "0.5s").
    static func timeText(_ seconds: Double) -> String {
        let rounded = (seconds * 1000).rounded() / 1000
        let text = String(rounded)
        return (text.hasSuffix(".0") ? String(text.dropLast(2)) : text) + "s"
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        guard meteredSeconds >= 0.001, meteredSeconds < 1_000_000 else {
            throw $meteredSeconds.needsValueError("How many seconds did you meter?")
        }
        // `at` makes each run a new opening, so running it twice fills the
        // screen in again even if the values were changed in between.
        let at = Int(Date().timeIntervalSince1970 * 1000)
        let time = Self.timeText(meteredSeconds)
        let link = "dorkroom://reciprocity?film=\(film.rawValue)&time=\(time)&at=\(at)"
        guard let url = URL(string: link) else {
            return .result()
        }
        await UIApplication.shared.open(url)
        return .result()
    }
}
