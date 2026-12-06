import Foundation

/// Shared between the app and the Continue Reading widget (compiled into both targets).
///
/// The web library lives in WKWebView's IndexedDB, which extensions can't read. The app
/// writes a small snapshot of recent reading positions to the App Group so the widget,
/// App Intents and the Home Screen quick action can show and open them.
enum DeezShared {
    static let appGroup = "group.online.deac.deezpdf"
    static let urlScheme = "deezpdf"
    static let widgetKind = "ContinueReading"

    static func openURL(pdfId: String) -> URL {
        var components = URLComponents()
        components.scheme = urlScheme
        components.host = "open"
        components.queryItems = [URLQueryItem(name: "id", value: pdfId)]
        return components.url!
    }

    static let continueURL = URL(string: "\(urlScheme)://continue")!
    static let libraryURL = URL(string: "\(urlScheme)://library")!
}

struct ReadingItem: Codable, Hashable, Identifiable {
    let id: String
    let name: String
    let page: Int
    let total: Int
    /// Milliseconds since 1970 (JavaScript `Date.now()`).
    let lastOpened: Double

    var progress: Double {
        guard total > 0 else { return 0 }
        return min(1, max(0, Double(page) / Double(total)))
    }

    var isFinished: Bool { total > 0 && page >= total }

    /// File name without a trailing ".pdf", for display.
    var title: String {
        let lower = name.lowercased()
        if lower.hasSuffix(".pdf"), name.count > 4 { return String(name.dropLast(4)) }
        return name
    }

    var pageLabel: String {
        if isFinished { return "Finished" }
        if total > 0 { return "Page \(page) of \(total)" }
        return "Page \(page)"
    }
}

struct ReadingSnapshot: Codable, Equatable {
    static let currentVersion = 1

    var version: Int = ReadingSnapshot.currentVersion
    var updatedAt: Double
    /// Most recently opened first.
    var items: [ReadingItem]

    static let empty = ReadingSnapshot(updatedAt: 0, items: [])

    /// What "continue reading" opens: the most recent PDF that isn't finished, else the most recent.
    var continueItem: ReadingItem? {
        items.first(where: { !$0.isFinished }) ?? items.first
    }
}

enum ReadingStore {
    private static let fileName = "reading-snapshot.json"

    /// App Group container when provisioned; otherwise the app's own Application Support,
    /// so App Intents in the app still work even if the group isn't set up yet.
    static var fileURL: URL? {
        let fm = FileManager.default
        if let group = fm.containerURL(forSecurityApplicationGroupIdentifier: DeezShared.appGroup) {
            return group.appendingPathComponent(fileName)
        }
        guard let support = try? fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true) else {
            return nil
        }
        return support.appendingPathComponent(fileName)
    }

    static var usesAppGroup: Bool {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: DeezShared.appGroup) != nil
    }

    static func load() -> ReadingSnapshot {
        guard let url = fileURL,
              let data = try? Data(contentsOf: url),
              let snapshot = try? JSONDecoder().decode(ReadingSnapshot.self, from: data),
              snapshot.version <= ReadingSnapshot.currentVersion
        else { return .empty }
        return snapshot
    }

    static func save(_ snapshot: ReadingSnapshot) throws {
        guard let url = fileURL else { throw CocoaError(.fileNoSuchFile) }
        let data = try JSONEncoder().encode(snapshot)
        // Readable after first unlock so Lock Screen widgets can render while the phone is locked.
        try data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
}
