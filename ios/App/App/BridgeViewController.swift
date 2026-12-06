import UIKit
import Capacitor

/// Main.storyboard's root view controller. Registers the app's own Capacitor plugin.
class BridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(DeezNativePlugin())
    }
}
