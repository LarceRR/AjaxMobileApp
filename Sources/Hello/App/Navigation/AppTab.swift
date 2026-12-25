import SwiftUI

enum AppTab: Hashable {
    case home
    case rooms
    case devices
    case automations
    case settings

    var title: String {
        switch self {
        case .home:
            "Дом"
        case .rooms:
            "Комнаты"
        case .devices:
            "Устройства"
        case .automations:
            "Автоматизации"
        case .settings:
            "Настройки"
        }
    }

    var systemImage: String {
        switch self {
        case .home:
            "house.fill"
        case .rooms:
            "square.grid.2x2.fill"
        case .devices:
            "lightbulb.fill"
        case .automations:
            "bolt.fill"
        case .settings:
            "gearshape.fill"
        }
    }
}
