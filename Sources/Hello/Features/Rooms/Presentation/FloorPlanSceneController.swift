#if canImport(UIKit)
import RealityKit
import UIKit
import simd

@MainActor
final class FloorPlanSceneController {
    private let rootEntity = Entity()
    private let wallGroup = Entity()
    private let outlineGroup = Entity()

    private var cameraEntity: Entity?
    private var roomEntities: [Int: ModelEntity] = [:]
    private var roomMarkers: [Int: ModelEntity] = [:]
    private var outlineEntities: [Entity] = []
    private var wallAnimationTask: Task<Void, Never>?

    private var cameraAzimuth: Float = -0.12
    private var cameraElevation: Float = 58 * .pi / 180
    private var cameraDistance: Float = 44
    private var baseCameraDistance: Float = 44
    private var zoomScale: Float = 1
    private let cameraTarget = SIMD3<Float>(0, 0.30, 0)
    private var currentWallProgress: Float = 0

    private let inactiveRoomMaterial = FloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.085, green: 0.12, blue: 0.112, alpha: 1),
        emission: UIColor(red: 0.02, green: 0.12, blue: 0.085, alpha: 1),
        emissionIntensity: 0.22
    )
    private let activeRoomMaterial = FloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.13, green: 0.30, blue: 0.235, alpha: 1),
        emission: UIColor(red: 0.08, green: 0.72, blue: 0.46, alpha: 1),
        emissionIntensity: 0.48
    )
    private let wallMaterial = FloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.16, green: 0.185, blue: 0.19, alpha: 1),
        opacity: 0.96
    )
    private let wallTopMaterial = FloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.29, green: 0.32, blue: 0.325, alpha: 1)
    )
    private let cornerMaterial = FloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.22, green: 0.245, blue: 0.25, alpha: 1)
    )
    private let slabMaterial = FloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.075, green: 0.085, blue: 0.09, alpha: 1)
    )
    private let gridMaterial = FloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.035, green: 0.09, blue: 0.072, alpha: 1),
        emission: UIColor(red: 0.025, green: 0.14, blue: 0.095, alpha: 1),
        emissionIntensity: 0.12
    )
    private let faceGlowMaterial = FloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.06, green: 0.78, blue: 0.49, alpha: 1),
        opacity: 0.17,
        emission: UIColor(red: 0.04, green: 0.92, blue: 0.58, alpha: 1),
        emissionIntensity: 1.1
    )
    private let edgeHaloMaterial = FloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.01, green: 0.70, blue: 0.46, alpha: 1),
        opacity: 0.075,
        emission: UIColor(red: 0.01, green: 0.82, blue: 0.53, alpha: 1),
        emissionIntensity: 2.0
    )
    private let edgeMidMaterial = FloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.02, green: 0.82, blue: 0.54, alpha: 1),
        opacity: 0.24,
        emission: UIColor(red: 0.02, green: 0.9, blue: 0.61, alpha: 1),
        emissionIntensity: 2.8
    )
    private let edgeCoreMaterial = FloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.48, green: 1, blue: 0.78, alpha: 1),
        opacity: 0.82,
        emission: UIColor(red: 0.48, green: 1, blue: 0.78, alpha: 1),
        emissionIntensity: 3.4
    )
    private let whiteMarkerMaterial = FloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.92, green: 1, blue: 0.97, alpha: 1),
        emission: UIColor(red: 0.82, green: 1, blue: 0.92, alpha: 1),
        emissionIntensity: 1.8
    )
    private let markerHaloMaterial = FloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.03, green: 0.8, blue: 0.52, alpha: 1),
        opacity: 0.14,
        emission: UIColor(red: 0.02, green: 0.85, blue: 0.56, alpha: 1),
        emissionIntensity: 2.5
    )
    private let roomMarkerMaterial = FloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.85, green: 0.66, blue: 0.22, alpha: 1),
        emission: UIColor(red: 0.6, green: 0.35, blue: 0.04, alpha: 1),
        emissionIntensity: 0.32
    )
    private let selectedRoomMarkerMaterial = FloorPlanSceneController.makeMaterial(
        color: UIColor(red: 1, green: 0.82, blue: 0.35, alpha: 1),
        emission: UIColor(red: 1, green: 0.64, blue: 0.12, alpha: 1),
        emissionIntensity: 1.0
    )

    private var hasInstalledScene = false

    func install(in arView: ARView) {
        guard !hasInstalledScene else { return }
        hasInstalledScene = true

        buildGround()
        buildRoomSurfaces()
        buildWalls()
        buildCornerMarkers()
        buildRoomMarkers()
        buildCameraAndLighting()

        rootEntity.addChild(wallGroup)
        rootEntity.addChild(outlineGroup)
        let anchor = AnchorEntity(world: .zero)
        anchor.addChild(rootEntity)
        arView.scene.addAnchor(anchor)

        selectRoom(id: FloorPlanGeometry.defaultSelectedRoomID)
        animateWalls()
        updateCamera()
    }

    func updateViewport(aspectRatio: Float) {
        guard aspectRatio.isFinite, aspectRatio > 0 else { return }

        let tangent = tan(16 * Float.pi / 180)
        let halfWidth = (
            abs(cos(cameraAzimuth)) * FloorPlanGeometry.sceneWidth
            + abs(sin(cameraAzimuth)) * FloorPlanGeometry.sceneDepth
        ) / 2
        let halfHeight = (
            sin(cameraElevation) * (
                abs(sin(cameraAzimuth)) * FloorPlanGeometry.sceneWidth
                + abs(cos(cameraAzimuth)) * FloorPlanGeometry.sceneDepth
            )
            + cos(cameraElevation) * FloorPlanGeometry.wallHeight
        ) / 2

        let horizontalFit = halfWidth / (tangent * aspectRatio)
        let verticalFit = halfHeight / tangent
        baseCameraDistance = min(max(max(horizontalFit, verticalFit) * 1.12, 22), 82)
        cameraDistance = min(max(baseCameraDistance * zoomScale, 22), 82)
        updateCamera()
    }

    func orbit(horizontal: Float, vertical: Float) {
        cameraAzimuth -= horizontal * 0.006
        cameraElevation = min(
            max(cameraElevation + vertical * 0.006, 0.16),
            1.43
        )
        updateCamera()
    }

    func zoom(by magnification: Float) {
        guard magnification.isFinite, magnification > 0 else { return }
        cameraDistance = min(max(cameraDistance / magnification, 22), 82)
        zoomScale = cameraDistance / baseCameraDistance
        updateCamera()
    }

    func resetCamera() {
        cameraAzimuth = -0.12
        cameraElevation = 58 * .pi / 180
        zoomScale = 1
        cameraDistance = baseCameraDistance
        updateCamera()
    }

    func selectRoom(named entityName: String) {
        let prefix = "floor-room-"
        guard entityName.hasPrefix(prefix),
              let id = Int(entityName.dropFirst(prefix.count)) else {
            return
        }
        selectRoom(id: id)
    }

    func stopAnimations() {
        wallAnimationTask?.cancel()
        wallAnimationTask = nil
        currentWallProgress = 1
        wallGroup.scale.y = 1
        outlineGroup.scale.y = 1
    }

    private func buildGround() {
        let ground = makeBox(
            name: "ground",
            size: SIMD3<Float>(80, 0.08, 80),
            position: SIMD3<Float>(0, -0.27, 0),
            material: Self.makeMaterial(
                color: UIColor(red: 0.025, green: 0.035, blue: 0.036, alpha: 1)
            )
        )
        rootEntity.addChild(ground)

        for index in -30...30 {
            let offset = Float(index) * 1.5
            let horizontal = makeBox(
                name: "grid-horizontal-\(index)",
                size: SIMD3<Float>(80, 0.004, 0.008),
                position: SIMD3<Float>(0, -0.225, offset),
                material: gridMaterial
            )
            let vertical = makeBox(
                name: "grid-vertical-\(index)",
                size: SIMD3<Float>(0.008, 0.004, 80),
                position: SIMD3<Float>(offset, -0.225, 0),
                material: gridMaterial
            )
            rootEntity.addChild(horizontal)
            rootEntity.addChild(vertical)
        }

        let slab = makeBox(
            name: "plan-slab",
            size: SIMD3<Float>(
                FloorPlanGeometry.sceneWidth + 0.16,
                0.24,
                FloorPlanGeometry.sceneDepth + 0.16
            ),
            position: SIMD3<Float>(0, -0.12, 0),
            material: slabMaterial
        )
        rootEntity.addChild(slab)
    }

    private func buildRoomSurfaces() {
        for room in FloorPlanGeometry.rooms {
            let floor = makeBox(
                name: "floor-room-\(room.id)",
                size: SIMD3<Float>(room.width, 0.018, room.depth),
                position: SIMD3<Float>(room.center.x, 0.014, room.center.z),
                material: inactiveRoomMaterial
            )

            let collision = CollisionComponent(shapes: [
                .generateBox(size: SIMD3<Float>(room.width, 0.08, room.depth))
            ])
            // ARView.entity(at:) uses CollisionComponent for hit testing.
            // InputTargetComponent is not needed here and requires iOS 18.
            floor.components.set(collision)

            roomEntities[room.id] = floor
            rootEntity.addChild(floor)
        }
    }

    private func buildWalls() {
        let height = FloorPlanGeometry.wallHeight
        let thickness = FloorPlanGeometry.wallThickness

        for (index, segment) in FloorPlanGeometry.wallSegments.enumerated() {
            let length = segment.length
            guard length > 0.001 else { continue }

            let wall = makeBar(
                name: "wall-\(index)",
                segment: segment,
                height: height,
                thickness: thickness,
                centerY: height / 2,
                material: wallMaterial
            )
            wallGroup.addChild(wall)

            let top = makeBar(
                name: "wall-top-\(index)",
                segment: segment,
                height: 0.022,
                thickness: thickness + 0.008,
                centerY: height + 0.011,
                material: wallTopMaterial
            )
            wallGroup.addChild(top)
        }

        let endpoints = Set(FloorPlanGeometry.wallSegments.flatMap {
            [$0.start, $0.end]
        })

        for (index, point) in endpoints.enumerated() {
            let post = makeBox(
                name: "wall-joint-\(index)",
                size: SIMD3<Float>(0.045, height, 0.045),
                position: SIMD3<Float>(point.x, height / 2, point.z),
                material: cornerMaterial
            )
            wallGroup.addChild(post)
        }
    }

    private func buildCornerMarkers() {
        for (index, point) in FloorPlanGeometry.outerCorners.enumerated() {
            let halo = ModelEntity(
                mesh: .generateSphere(radius: 0.105),
                materials: [markerHaloMaterial]
            )
            halo.name = "corner-halo-\(index)"
            halo.position = SIMD3<Float>(point.x, 0.045, point.z)
            rootEntity.addChild(halo)

            let core = ModelEntity(
                mesh: .generateSphere(radius: 0.035),
                materials: [whiteMarkerMaterial]
            )
            core.name = "corner-marker-\(index)"
            core.position = SIMD3<Float>(point.x, 0.045, point.z)
            rootEntity.addChild(core)
        }
    }

    private func buildRoomMarkers() {
        for room in FloorPlanGeometry.rooms {
            let marker = ModelEntity(
                mesh: .generateSphere(radius: 0.065),
                materials: [roomMarkerMaterial]
            )
            marker.name = "room-marker-\(room.id)"
            marker.position = SIMD3<Float>(
                room.center.x,
                0.065,
                room.center.z
            )
            roomMarkers[room.id] = marker
            rootEntity.addChild(marker)
        }
    }

    private func buildCameraAndLighting() {
        let camera = Entity()
        var cameraComponent = PerspectiveCameraComponent()
        cameraComponent.fieldOfViewInDegrees = 32
        camera.components.set(cameraComponent)
        rootEntity.addChild(camera)
        cameraEntity = camera

        let light = Entity()
        light.components.set(
            DirectionalLightComponent(color: .white, intensity: 1_900)
        )
        light.look(
            at: SIMD3<Float>(0, 0, 0),
            from: SIMD3<Float>(-7, 12, 9),
            relativeTo: rootEntity
        )
        rootEntity.addChild(light)
    }

    private func selectRoom(id: Int) {
        guard let room = FloorPlanGeometry.rooms.first(where: { $0.id == id }) else {
            return
        }

        for (roomID, entity) in roomEntities {
            entity.model?.materials = [
                roomID == id ? activeRoomMaterial : inactiveRoomMaterial
            ]
        }

        for (roomID, marker) in roomMarkers {
            marker.model?.materials = [
                roomID == id ? selectedRoomMarkerMaterial : roomMarkerMaterial
            ]
        }

        clearOutline()
        let thickness = FloorPlanGeometry.wallThickness

        for segment in FloorPlanGeometry.boundarySegments(for: room) {
            let face = makeBar(
                name: "selected-wall-face",
                segment: segment,
                height: FloorPlanGeometry.wallHeight,
                thickness: thickness + 0.012,
                centerY: FloorPlanGeometry.wallHeight / 2,
                material: faceGlowMaterial
            )
            addOutline(face)

            for (height, centerY) in [
                (0.09 as Float, FloorPlanGeometry.wallHeight + 0.01),
                (0.09 as Float, 0.03)
            ] {
                addOutline(makeBar(
                    name: "selected-wall-halo",
                    segment: segment,
                    height: height,
                    thickness: thickness + 0.13,
                    centerY: centerY,
                    material: edgeHaloMaterial
                ))
                addOutline(makeBar(
                    name: "selected-wall-mid",
                    segment: segment,
                    height: 0.04,
                    thickness: thickness + 0.04,
                    centerY: centerY,
                    material: edgeMidMaterial
                ))
                addOutline(makeBar(
                    name: "selected-wall-core",
                    segment: segment,
                    height: 0.018,
                    thickness: 0.024,
                    centerY: centerY,
                    material: edgeCoreMaterial
                ))
            }
        }

        for point in room.points {
            let halo = makeBox(
                name: "selected-corner-halo",
                size: SIMD3<Float>(
                    thickness + 0.08,
                    0.022,
                    thickness + 0.08
                ),
                position: SIMD3<Float>(point.x, 0.022, point.z),
                material: edgeHaloMaterial
            )
            addOutline(halo)

            let core = makeBox(
                name: "selected-corner-core",
                size: SIMD3<Float>(0.024, 0.022, 0.024),
                position: SIMD3<Float>(point.x, 0.022, point.z),
                material: edgeCoreMaterial
            )
            addOutline(core)
        }

        outlineGroup.scale.y = currentWallProgress
    }

    private func addOutline(_ entity: Entity) {
        outlineEntities.append(entity)
        outlineGroup.addChild(entity)
    }

    private func clearOutline() {
        outlineEntities.forEach { $0.removeFromParent() }
        outlineEntities.removeAll(keepingCapacity: true)
    }

    private func makeBar(
        name: String,
        segment: FloorPlanSegment,
        height: Float,
        thickness: Float,
        centerY: Float,
        material: PhysicallyBasedMaterial
    ) -> ModelEntity {
        let angle = -atan2(
            segment.end.z - segment.start.z,
            segment.end.x - segment.start.x
        )
        let bar = makeBox(
            name: name,
            size: SIMD3<Float>(segment.length, height, thickness),
            position: SIMD3<Float>(
                (segment.start.x + segment.end.x) / 2,
                centerY,
                (segment.start.z + segment.end.z) / 2
            ),
            material: material
        )
        bar.orientation = simd_quatf(
            angle: angle,
            axis: SIMD3<Float>(0, 1, 0)
        )
        return bar
    }

    private func makeBox(
        name: String,
        size: SIMD3<Float>,
        position: SIMD3<Float>,
        material: PhysicallyBasedMaterial
    ) -> ModelEntity {
        let entity = ModelEntity(
            mesh: .generateBox(size: size),
            materials: [material]
        )
        entity.name = name
        entity.position = position
        return entity
    }

    private func updateCamera() {
        guard let cameraEntity else { return }

        let horizontalRadius = cameraDistance * cos(cameraElevation)
        let cameraPosition = SIMD3<Float>(
            sin(cameraAzimuth) * horizontalRadius,
            sin(cameraElevation) * cameraDistance + cameraTarget.y,
            cos(cameraAzimuth) * horizontalRadius
        )
        cameraEntity.look(
            at: cameraTarget,
            from: cameraPosition,
            relativeTo: rootEntity
        )
    }

    private func animateWalls() {
        wallAnimationTask?.cancel()
        currentWallProgress = 0
        wallGroup.scale.y = 0
        outlineGroup.scale.y = 0

        wallAnimationTask = Task { @MainActor [weak self] in
            let startedAt = ProcessInfo.processInfo.systemUptime
            let duration: TimeInterval = 1.55

            while !Task.isCancelled {
                guard let self else { return }
                let elapsed = ProcessInfo.processInfo.systemUptime - startedAt
                let progress = min(Float(elapsed / duration), 1)
                let eased = 1 - pow(1 - progress, 3)

                self.currentWallProgress = eased
                self.wallGroup.scale.y = eased
                self.outlineGroup.scale.y = eased

                if progress >= 1 { break }

                do {
                    try await Task.sleep(for: .milliseconds(16))
                } catch {
                    return
                }
            }

            guard let self else { return }
            self.currentWallProgress = 1
            self.wallGroup.scale.y = 1
            self.outlineGroup.scale.y = 1
            self.wallAnimationTask = nil
        }
    }

    private static func makeMaterial(
        color: UIColor,
        opacity: Float = 1,
        emission: UIColor? = nil,
        emissionIntensity: Float = 0
    ) -> PhysicallyBasedMaterial {
        var material = PhysicallyBasedMaterial()
        material.baseColor = .init(tint: color)
        material.roughness = .init(floatLiteral: 0.7)
        material.metallic = .init(floatLiteral: 0)

        if opacity < 1 {
            material.blending = .transparent(
                opacity: .init(floatLiteral: opacity)
            )
        }

        if let emission {
            material.emissiveColor = .init(color: emission)
            material.emissiveIntensity = emissionIntensity
        }

        return material
    }
}

#endif
