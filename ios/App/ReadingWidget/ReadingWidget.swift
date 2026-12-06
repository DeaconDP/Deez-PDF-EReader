import SwiftUI
import WidgetKit

// "Continue Reading": the PDF you're in the middle of, its page and progress, one tap from the
// Home Screen or Lock Screen. Data comes from the snapshot the app writes to the App Group
// (Shared/ReadingSnapshot.swift); the app reloads this widget whenever reading progress changes.

struct ReadingEntry: TimelineEntry {
    let date: Date
    let snapshot: ReadingSnapshot
}

struct ReadingProvider: TimelineProvider {
    static let sample = ReadingSnapshot(updatedAt: 0, items: [
        ReadingItem(id: "sample-1", name: "Pride and Prejudice.pdf", page: 112, total: 279, lastOpened: 0),
        ReadingItem(id: "sample-2", name: "The Art of War.pdf", page: 18, total: 64, lastOpened: 0),
        ReadingItem(id: "sample-3", name: "Meditations.pdf", page: 5, total: 190, lastOpened: 0),
    ])

    func placeholder(in context: Context) -> ReadingEntry {
        ReadingEntry(date: Date(), snapshot: Self.sample)
    }

    func getSnapshot(in context: Context, completion: @escaping (ReadingEntry) -> Void) {
        let stored = ReadingStore.load()
        // The widget gallery shows sample books until the user has read something.
        completion(ReadingEntry(date: Date(), snapshot: context.isPreview && stored.items.isEmpty ? Self.sample : stored))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<ReadingEntry>) -> Void) {
        // Nothing changes on its own; the app calls reloadTimelines when progress changes.
        completion(Timeline(entries: [ReadingEntry(date: Date(), snapshot: ReadingStore.load())], policy: .never))
    }
}

private enum Brand {
    static let sky = Color(red: 0x1c / 255, green: 0xb0 / 255, blue: 0xf6 / 255)
    static let ink = Color(red: 0x13 / 255, green: 0x1f / 255, blue: 0x24 / 255)
    static let deepSky = Color(red: 0x08 / 255, green: 0x70 / 255, blue: 0xa6 / 255)
}

struct ReadingWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: ReadingEntry

    private var current: ReadingItem? { entry.snapshot.continueItem }
    private var others: [ReadingItem] {
        entry.snapshot.items.filter { $0.id != current?.id }.prefix(2).map { $0 }
    }

    var body: some View {
        content
            .widgetURL(current.map { DeezShared.openURL(pdfId: $0.id) } ?? DeezShared.libraryURL)
    }

    @ViewBuilder
    private var content: some View {
        switch family {
        case .accessoryCircular: circular
        case .accessoryRectangular: rectangular
        case .accessoryInline: inline
        case .systemMedium: medium
        default: small
        }
    }

    // MARK: Home Screen

    private var small: some View {
        VStack(alignment: .leading, spacing: 6) {
            header
            if let current {
                Text(current.title)
                    .font(.headline)
                    .lineLimit(3)
                    .minimumScaleFactor(0.85)
                Spacer(minLength: 0)
                progressFooter(current)
            } else {
                emptyMessage
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private var medium: some View {
        HStack(alignment: .top, spacing: 14) {
            small
            if !others.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Recent")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    ForEach(others) { item in
                        Link(destination: DeezShared.openURL(pdfId: item.id)) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(item.title)
                                    .font(.subheadline.weight(.medium))
                                    .lineLimit(2)
                                ProgressBar(value: item.progress, height: 4)
                            }
                        }
                    }
                    Spacer(minLength: 0)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            }
        }
    }

    private var header: some View {
        Label {
            Text(current == nil ? "DeezPDF" : "Continue reading")
                .font(.caption.weight(.semibold))
        } icon: {
            Image(systemName: "book.fill")
        }
        .foregroundStyle(Brand.sky)
        .lineLimit(1)
    }

    private func progressFooter(_ item: ReadingItem) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(item.pageLabel)
                .font(.caption)
                .foregroundStyle(.secondary)
                .monospacedDigit()
            ProgressBar(value: item.progress, height: 6)
        }
    }

    private var emptyMessage: some View {
        VStack(alignment: .leading, spacing: 4) {
            Spacer(minLength: 0)
            Text("Nothing open yet")
                .font(.headline)
            Text("Open a PDF in DeezPDF and it shows up here.")
                .font(.caption)
                .foregroundStyle(.secondary)
        }
    }

    // MARK: Lock Screen

    private var circular: some View {
        Gauge(value: current?.progress ?? 0) {
            Image(systemName: "book.fill")
        } currentValueLabel: {
            if let current, current.total > 0 {
                Text("\(Int((current.progress * 100).rounded()))")
            } else {
                Image(systemName: "book.fill")
            }
        }
        .gaugeStyle(.accessoryCircularCapacity)
    }

    private var rectangular: some View {
        VStack(alignment: .leading, spacing: 2) {
            if let current {
                Label(current.title, systemImage: "book.fill")
                    .font(.headline)
                    .lineLimit(1)
                Text(current.pageLabel)
                    .font(.caption)
                    .monospacedDigit()
                ProgressView(value: current.progress)
                    .progressViewStyle(.linear)
            } else {
                Label("DeezPDF", systemImage: "book.fill")
                    .font(.headline)
                Text("Open a PDF to continue it here")
                    .font(.caption)
                    .lineLimit(2)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var inline: some View {
        if let current {
            Label("\(current.title) · \(current.pageLabel)", systemImage: "book.fill")
        } else {
            Label("DeezPDF", systemImage: "book.fill")
        }
    }
}

private struct ProgressBar: View {
    let value: Double
    let height: CGFloat

    var body: some View {
        GeometryReader { proxy in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.secondary.opacity(0.25))
                Capsule().fill(Brand.sky)
                    .frame(width: max(height, proxy.size.width * value))
            }
        }
        .frame(height: height)
        .accessibilityElement()
        .accessibilityLabel("Progress")
        .accessibilityValue("\(Int((value * 100).rounded())) percent")
    }
}

struct ContinueReadingWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: DeezShared.widgetKind, provider: ReadingProvider()) { entry in
            ReadingWidgetView(entry: entry)
                .containerBackground(for: .widget) {
                    WidgetBackground()
                }
        }
        .configurationDisplayName("Continue Reading")
        .description("Jump back into the PDF you're reading, at the page you left off.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

private struct WidgetBackground: View {
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        if colorScheme == .dark {
            LinearGradient(colors: [Brand.ink, Brand.deepSky.opacity(0.55)], startPoint: .top, endPoint: .bottomTrailing)
        } else {
            LinearGradient(colors: [Color.white, Brand.sky.opacity(0.14)], startPoint: .top, endPoint: .bottomTrailing)
        }
    }
}

@main
struct DeezWidgets: WidgetBundle {
    var body: some Widget {
        ContinueReadingWidget()
    }
}

#Preview(as: .systemSmall) {
    ContinueReadingWidget()
} timeline: {
    ReadingEntry(date: .now, snapshot: ReadingProvider.sample)
    ReadingEntry(date: .now, snapshot: .empty)
}

#Preview(as: .systemMedium) {
    ContinueReadingWidget()
} timeline: {
    ReadingEntry(date: .now, snapshot: ReadingProvider.sample)
}
