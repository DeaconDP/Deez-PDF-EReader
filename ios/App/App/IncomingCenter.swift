import Foundation
import UIKit

/// Things the system hands the app that the web UI must act on:
/// - PDFs opened from Files, Mail, Safari or the share sheet ("Open in DeezPDF").
/// - Open requests from the widget, App Intents, `deezpdf://` links and the Home Screen quick action.
///
/// The scene delegate feeds this before the web view exists (cold launch), so everything is queued
/// here and the `DeezNative` plugin drains it when the web UI asks. Incoming files are copied to
/// Application Support (not tmp) so an import interrupted by the app being killed is retried on the
/// next launch.
final class IncomingCenter {
    static let shared = IncomingCenter()

    static let importsChanged = Notification.Name("DeezIncomingImportsChanged")
    static let actionsChanged = Notification.Name("DeezIncomingActionsChanged")

    static let continueShortcutType = "online.deac.deezpdf.continue-reading"

    enum Action: Equatable {
        case open(id: String)
        case continueReading
        case library

        var payload: [String: Any] {
            switch self {
            case .open(let id): return ["type": "open", "id": id]
            case .continueReading: return ["type": "continue"]
            case .library: return ["type": "library"]
            }
        }
    }

    struct StagedImport {
        let id: String
        let name: String
        let size: Int
        let fileURL: URL

        var payload: [String: Any] {
            ["id": id, "name": name, "size": size, "path": fileURL.path]
        }
    }

    private let queue = DispatchQueue(label: "online.deac.deezpdf.incoming", qos: .userInitiated)
    private var pendingActions: [Action] = []
    private var rejectedNames: [String] = []
    private let lock = NSLock()

    private init() {}

    // MARK: Entry points (main thread)

    /// Returns true when the URL was ours to handle.
    @discardableResult
    func handle(url: URL) -> Bool {
        if url.isFileURL {
            stageFile(at: url)
            return true
        }
        guard url.scheme?.lowercased() == DeezShared.urlScheme else { return false }
        switch url.host?.lowercased() {
        case "open":
            let id = URLComponents(url: url, resolvingAgainstBaseURL: false)?
                .queryItems?.first(where: { $0.name == "id" })?.value ?? ""
            enqueue(id.isEmpty ? .library : .open(id: id))
        case "continue":
            enqueue(.continueReading)
        default:
            enqueue(.library)
        }
        return true
    }

    @discardableResult
    func handle(shortcutItem: UIApplicationShortcutItem) -> Bool {
        guard shortcutItem.type == Self.continueShortcutType else { return false }
        enqueue(.continueReading)
        return true
    }

    func enqueue(_ action: Action) {
        lock.lock()
        // Only the latest navigation request matters.
        pendingActions = [action]
        lock.unlock()
        NotificationCenter.default.post(name: Self.actionsChanged, object: nil)
    }

    // MARK: Drained by the plugin

    func takeActions() -> [Action] {
        lock.lock()
        defer { lock.unlock() }
        let actions = pendingActions
        pendingActions = []
        return actions
    }

    func takeRejectedNames() -> [String] {
        lock.lock()
        defer { lock.unlock() }
        let names = rejectedNames
        rejectedNames = []
        return names
    }

    /// Staged files waiting for the web UI to copy them into the library, oldest first.
    func pendingImports() -> [StagedImport] {
        guard let root = Self.stagingRoot,
              let dirs = try? FileManager.default.contentsOfDirectory(
                at: root, includingPropertiesForKeys: [.creationDateKey], options: [.skipsHiddenFiles])
        else { return [] }

        return dirs.compactMap { dir -> (StagedImport, Date)? in
            guard let file = try? FileManager.default.contentsOfDirectory(
                at: dir, includingPropertiesForKeys: [.fileSizeKey], options: [.skipsHiddenFiles]).first,
                let values = try? file.resourceValues(forKeys: [.fileSizeKey])
            else { return nil }
            let created = (try? dir.resourceValues(forKeys: [.creationDateKey]).creationDate) ?? .distantPast
            let item = StagedImport(id: dir.lastPathComponent, name: file.lastPathComponent,
                                    size: values.fileSize ?? 0, fileURL: file)
            return (item, created)
        }
        .sorted { $0.1 < $1.1 }
        .map(\.0)
    }

    func finishImport(id: String) {
        guard let root = Self.stagingRoot,
              // Ids are UUIDs we created; refuse anything that could escape the staging folder.
              UUID(uuidString: id) != nil
        else { return }
        try? FileManager.default.removeItem(at: root.appendingPathComponent(id, isDirectory: true))
    }

    // MARK: Staging

    static var stagingRoot: URL? {
        guard let support = try? FileManager.default.url(
            for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        else { return nil }
        var root = support.appendingPathComponent("IncomingPDFs", isDirectory: true)
        if !FileManager.default.fileExists(atPath: root.path) {
            try? FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
            var values = URLResourceValues()
            values.isExcludedFromBackup = true
            try? root.setResourceValues(values)
        }
        return root
    }

    private func stageFile(at source: URL) {
        queue.async {
            let accessing = source.startAccessingSecurityScopedResource()
            defer { if accessing { source.stopAccessingSecurityScopedResource() } }

            let name = Self.safeFileName(source.lastPathComponent)
            var staged = false
            var coordinationError: NSError?
            // Coordinated read so iCloud Drive / File Provider files are downloaded first.
            NSFileCoordinator().coordinate(readingItemAt: source, options: [.withoutChanges], error: &coordinationError) { readURL in
                guard Self.looksLikePdf(readURL), let root = Self.stagingRoot else { return }
                let id = UUID().uuidString
                let dir = root.appendingPathComponent(id, isDirectory: true)
                // Copy into a hidden folder and rename it when complete: pendingImports() skips hidden
                // items, so the web UI never imports (and then deletes) a half-copied file while a
                // second PDF is still being staged.
                let partial = root.appendingPathComponent(".\(id)", isDirectory: true)
                do {
                    try FileManager.default.createDirectory(at: partial, withIntermediateDirectories: true)
                    try FileManager.default.copyItem(at: readURL, to: partial.appendingPathComponent(name))
                    try FileManager.default.moveItem(at: partial, to: dir)
                    staged = true
                } catch {
                    try? FileManager.default.removeItem(at: partial)
                    try? FileManager.default.removeItem(at: dir)
                    NSLog("DeezPDF: could not stage \(name): \(error.localizedDescription)")
                }
            }
            if let coordinationError {
                NSLog("DeezPDF: could not read \(name): \(coordinationError.localizedDescription)")
            }
            Self.removeIfInOwnInbox(source)

            if !staged {
                self.lock.lock()
                self.rejectedNames.append(name)
                self.lock.unlock()
            }
            DispatchQueue.main.async {
                NotificationCenter.default.post(name: Self.importsChanged, object: nil)
            }
        }
    }

    /// PDF header check: "%PDF-" must appear in the first 1 KB.
    static func looksLikePdf(_ url: URL) -> Bool {
        guard let handle = try? FileHandle(forReadingFrom: url) else { return false }
        defer { try? handle.close() }
        let head = handle.readData(ofLength: 1024)
        return head.range(of: Data("%PDF-".utf8)) != nil
    }

    static func safeFileName(_ raw: String) -> String {
        var name = raw.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")
        if name.isEmpty || name == "." || name == ".." { name = "Document" }
        if !name.lowercased().hasSuffix(".pdf") { name += ".pdf" }
        return name
    }

    /// Files from Mail and similar arrive as copies in Documents/Inbox; we've taken our own copy.
    private static func removeIfInOwnInbox(_ url: URL) {
        guard let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return }
        let inbox = docs.appendingPathComponent("Inbox", isDirectory: true).resolvingSymlinksInPath().path
        if url.resolvingSymlinksInPath().path.hasPrefix(inbox + "/") {
            try? FileManager.default.removeItem(at: url)
        }
    }
}
