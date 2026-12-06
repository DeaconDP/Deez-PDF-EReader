import AppIntents
import Foundation

// Siri, Shortcuts, Spotlight and the Action button: "Continue reading in DeezPDF" and
// "Open <PDF> in DeezPDF". Both open the app and hand the request to the web UI through
// IncomingCenter. The PDF list comes from the reading snapshot the web UI keeps up to date.

@available(iOS 16.0, *)
struct RecentPdfEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "PDF"
    static var defaultQuery = RecentPdfQuery()

    let id: String
    let title: String
    let pageLabel: String

    init(item: ReadingItem) {
        id = item.id
        title = item.title
        pageLabel = item.pageLabel
    }

    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(title)", subtitle: "\(pageLabel)")
    }
}

@available(iOS 16.0, *)
struct RecentPdfQuery: EntityStringQuery {
    private var items: [ReadingItem] { ReadingStore.load().items }

    func entities(for identifiers: [String]) async throws -> [RecentPdfEntity] {
        let wanted = Set(identifiers)
        return items.filter { wanted.contains($0.id) }.map(RecentPdfEntity.init)
    }

    func entities(matching string: String) async throws -> [RecentPdfEntity] {
        let needle = string.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !needle.isEmpty else { return try await suggestedEntities() }
        return items
            .filter { $0.title.range(of: needle, options: [.caseInsensitive, .diacriticInsensitive]) != nil }
            .map(RecentPdfEntity.init)
    }

    func suggestedEntities() async throws -> [RecentPdfEntity] {
        items.map(RecentPdfEntity.init)
    }
}

@available(iOS 16.0, *)
struct ContinueReadingIntent: AppIntent {
    static var title: LocalizedStringResource = "Continue Reading"
    static var description = IntentDescription("Opens the PDF you were last reading in DeezPDF, at the page you left off.")
    static var openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        IncomingCenter.shared.enqueue(.continueReading)
        return .result()
    }
}

@available(iOS 16.0, *)
struct OpenPdfIntent: AppIntent {
    static var title: LocalizedStringResource = "Open PDF"
    static var description = IntentDescription("Opens one of your recent PDFs in DeezPDF.")
    static var openAppWhenRun = true

    @Parameter(title: "PDF")
    var pdf: RecentPdfEntity

    static var parameterSummary: some ParameterSummary {
        Summary("Open \(\.$pdf)")
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        IncomingCenter.shared.enqueue(.open(id: pdf.id))
        return .result()
    }
}

@available(iOS 16.0, *)
struct DeezShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: ContinueReadingIntent(),
            phrases: [
                "Continue reading in \(.applicationName)",
                "Open my last PDF in \(.applicationName)",
                "Resume reading in \(.applicationName)",
            ],
            shortTitle: "Continue Reading",
            systemImageName: "book"
        )
        AppShortcut(
            intent: OpenPdfIntent(),
            phrases: [
                "Open \(\.$pdf) in \(.applicationName)",
                "Read \(\.$pdf) in \(.applicationName)",
            ],
            shortTitle: "Open PDF",
            systemImageName: "doc.richtext"
        )
    }
}
