import SwiftUI

struct RoomsScreen: View {
    #if canImport(UIKit)
    @State private var sceneController = FloorPlanSceneController()
    #endif

    var body: some View {
        #if canImport(UIKit)
        GeometryReader { geometry in
            FloorPlanSceneView(
                controller: sceneController,
                aspectRatio: Float(
                    geometry.size.width / max(geometry.size.height, 1)
                )
            )
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .background(Color.black)
        .toolbar(.hidden, for: .navigationBar)
        #else
        Text("Комнаты")
            .font(.largeTitle.weight(.semibold))
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .padding()
        #endif
    }
}
