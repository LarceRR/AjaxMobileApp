#if canImport(UIKit)
import RealityKit
import UIKit
import simd

private struct FloorPlanBoxMeshBuilder {
    private static let faces: [(normal: SIMD3<Float>, corners: [SIMD3<Float>])] = [
        (SIMD3<Float>(0, 0, 1), [
            SIMD3<Float>(-1, -1, 1),
            SIMD3<Float>(1, -1, 1),
            SIMD3<Float>(1, 1, 1),
            SIMD3<Float>(-1, 1, 1)
        ]),
        (SIMD3<Float>(0, 0, -1), [
            SIMD3<Float>(1, -1, -1),
            SIMD3<Float>(-1, -1, -1),
            SIMD3<Float>(-1, 1, -1),
            SIMD3<Float>(1, 1, -1)
        ]),
        (SIMD3<Float>(1, 0, 0), [
            SIMD3<Float>(1, -1, 1),
            SIMD3<Float>(1, -1, -1),
            SIMD3<Float>(1, 1, -1),
            SIMD3<Float>(1, 1, 1)
        ]),
        (SIMD3<Float>(-1, 0, 0), [
            SIMD3<Float>(-1, -1, -1),
            SIMD3<Float>(-1, -1, 1),
            SIMD3<Float>(-1, 1, 1),
            SIMD3<Float>(-1, 1, -1)
        ]),
        (SIMD3<Float>(0, 1, 0), [
            SIMD3<Float>(-1, 1, 1),
            SIMD3<Float>(1, 1, 1),
            SIMD3<Float>(1, 1, -1),
            SIMD3<Float>(-1, 1, -1)
        ]),
        (SIMD3<Float>(0, -1, 0), [
            SIMD3<Float>(-1, -1, -1),
            SIMD3<Float>(1, -1, -1),
            SIMD3<Float>(1, -1, 1),
            SIMD3<Float>(-1, -1, 1)
        ])
    ]

    private(set) var positions: [SIMD3<Float>]
    private(set) var normals: [SIMD3<Float>]
    private(set) var indices: [UInt32]

    init(expectedBoxCount: Int = 0) {
        let boxCount = max(0, expectedBoxCount)
        positions = []
        normals = []
        indices = []
        positions.reserveCapacity(boxCount * 24)
        normals.reserveCapacity(boxCount * 24)
        indices.reserveCapacity(boxCount * 36)
    }

    var isEmpty: Bool { indices.isEmpty }

    mutating func appendBox(
        center: SIMD3<Float>,
        size: SIMD3<Float>,
        rotation: simd_quatf
    ) {
        let halfSize = size * 0.5

        for face in Self.faces {
            let firstIndex = UInt32(positions.count)
            let transformedNormal = rotation.act(face.normal)

            for unitCorner in face.corners {
                let corner = unitCorner * halfSize
                positions.append(center + rotation.act(corner))
                normals.append(transformedNormal)
            }

            indices.append(contentsOf: [
                firstIndex, firstIndex + 1, firstIndex + 2,
                firstIndex, firstIndex + 2, firstIndex + 3
            ])
        }
    }

    func makeMesh(name: String) throws -> MeshResource? {
        guard !isEmpty else { return nil }

        var descriptor = MeshDescriptor(name: name)
        descriptor.positions = MeshBuffers.Positions(positions)
        descriptor.normals = MeshBuffers.Normals(normals)
        descriptor.primitives = .triangles(indices)
        return try MeshResource.generate(from: [descriptor])
    }
}

@MainActor
final class FloorPlanSceneController {
    private let rootEntity = Entity()
    private let wallGroup = Entity()
    private let outlineGroup = Entity()

    private var cameraEntity: Entity?
    private var roomEntities: [Int: ModelEntity] = [:]
    private var roomMarkers: [Int: ModelEntity] = [:]
    private var roomOutlineGroups: [Int: Entity] = [:]
    private var selectedRoomID: Int?
    private var wallAnimation: AnimationPlaybackController?
    private var outlineAnimation: AnimationPlaybackController?
    private var lastAspectRatio: Float?

    private var cameraAzimuth: Float = -0.12
    private var cameraElevation: Float = 58 * .pi / 180
    private var cameraDistance: Float = 44
    private var baseCameraDistance: Float = 44
    private var zoomScale: Float = 1
    private let cameraTarget = SIMD3<Float>(0, 0.30, 0)

    private static let unitBoxMesh = MeshResource.generateBox(size: 1)
    private static let unitSphereMesh = MeshResource.generateSphere(radius: 0.5)
    private static let floorHitTestShape = ShapeResource.generateBox(
        size: SIMD3<Float>(1, 4.5, 1)
    )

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
        let shouldBuildScene = !hasInstalledScene

        if shouldBuildScene {
            buildGround()
            buildRoomSurfaces()
            buildWalls()
            buildCornerMarkers()
            buildRoomMarkers()
            buildCameraAndLighting()

            rootEntity.addChild(wallGroup)
            rootEntity.addChild(outlineGroup)
            hasInstalledScene = true
        }

        rootEntity.removeFromParent()
        let anchor = AnchorEntity(world: .zero)
        anchor.addChild(rootEntity)
        arView.scene.addAnchor(anchor)

        if shouldBuildScene {
            selectRoom(id: FloorPlanGeometry.defaultSelectedRoomID)
            animateWalls()
        }

        updateCamera()
    }

    func updateViewport(aspectRatio: Float) {
        guard aspectRatio.isFinite,
              aspectRatio > 0,
              lastAspectRatio.map({ abs($0 - aspectRatio) > 0.001 }) ?? true else {
            return
        }
        lastAspectRatio = aspectRatio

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
        wallAnimation?.stop()
        outlineAnimation?.stop()
        wallAnimation = nil
        outlineAnimation = nil
        wallGroup.scale = SIMD3<Float>(repeating: 1)
        outlineGroup.scale = SIMD3<Float>(repeating: 1)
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

        var gridMesh = FloorPlanBoxMeshBuilder(expectedBoxCount: 122)
        let identity = simd_quatf(angle: 0, axis: SIMD3<Float>(0, 1, 0))

        for index in -30...30 {
            let offset = Float(index) * 1.5

            gridMesh.appendBox(
                center: SIMD3<Float>(0, -0.225, offset),
                size: SIMD3<Float>(80, 0.004, 0.008),
                rotation: identity
            )
            gridMesh.appendBox(
                center: SIMD3<Float>(offset, -0.225, 0),
                size: SIMD3<Float>(0.008, 0.004, 80),
                rotation: identity
            )
        }

        addMesh(
            gridMesh,
            name: "ground-grid",
            material: gridMaterial,
            to: rootEntity
        )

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
                Self.floorHitTestShape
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

        let endpoints = Set(FloorPlanGeometry.wallSegments.flatMap {
            [$0.start, $0.end]
        })

        var wallMesh = FloorPlanBoxMeshBuilder(
            expectedBoxCount: FloorPlanGeometry.wallSegments.count
        )
        var topMesh = FloorPlanBoxMeshBuilder(
            expectedBoxCount: FloorPlanGeometry.wallSegments.count
        )
        var jointMesh = FloorPlanBoxMeshBuilder(expectedBoxCount: endpoints.count)

        for segment in FloorPlanGeometry.wallSegments where segment.length > 0.001 {
            appendBar(
                to: &wallMesh,
                segment: segment,
                height: height,
                thickness: thickness,
                centerY: height / 2
            )
            appendBar(
                to: &topMesh,
                segment: segment,
                height: 0.022,
                thickness: thickness + 0.008,
                centerY: height + 0.011
            )
        }

        for point in endpoints {
            jointMesh.appendBox(
                center: SIMD3<Float>(point.x, height / 2, point.z),
                size: SIMD3<Float>(0.045, height, 0.045),
                rotation: simd_quatf(angle: 0, axis: SIMD3<Float>(0, 1, 0))
            )
        }

        addMesh(wallMesh, name: "walls-batched", material: wallMaterial, to: wallGroup)
        addMesh(topMesh, name: "wall-tops-batched", material: wallTopMaterial, to: wallGroup)
        addMesh(jointMesh, name: "wall-joints-batched", material: cornerMaterial, to: wallGroup)
    }

    private func buildCornerMarkers() {
        for (index, point) in FloorPlanGeometry.outerCorners.enumerated() {
            rootEntity.addChild(makeSphere(
                name: "corner-halo-\(index)",
                radius: 0.105,
                position: SIMD3<Float>(point.x, 0.045, point.z),
                material: markerHaloMaterial
            ))

            rootEntity.addChild(makeSphere(
                name: "corner-marker-\(index)",
                radius: 0.035,
                position: SIMD3<Float>(point.x, 0.045, point.z),
                material: whiteMarkerMaterial
            ))
        }
    }

    private func buildRoomMarkers() {
        for room in FloorPlanGeometry.rooms {
            let marker = makeSphere(
                name: "room-marker-\(room.id)",
                radius: 0.065,
                position: SIMD3<Float>(
                    room.center.x,
                    0.065,
                    room.center.z
                ),
                material: roomMarkerMaterial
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
        guard let room = FloorPlanGeometry.rooms.first(where: { $0.id == id }),
              selectedRoomID != id else {
            return
        }

        selectedRoomID = id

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

        for (roomID, group) in roomOutlineGroups {
            group.isEnabled = roomID == id
        }

        let outline = roomOutlineGroups[id] ?? buildRoomOutline(for: room)
        outline.isEnabled = true
    }

    private func buildRoomOutline(for room: FloorPlanRoom) -> Entity {
        let boundarySegments = FloorPlanGeometry.boundarySegments(for: room)
        var faceMesh = FloorPlanBoxMeshBuilder(
            expectedBoxCount: boundarySegments.count
        )
        var haloMesh = FloorPlanBoxMeshBuilder(
            expectedBoxCount: boundarySegments.count * 2 + room.points.count
        )
        var midMesh = FloorPlanBoxMeshBuilder(
            expectedBoxCount: boundarySegments.count * 2
        )
        var coreMesh = FloorPlanBoxMeshBuilder(
            expectedBoxCount: boundarySegments.count * 2 + room.points.count
        )

        let thickness = FloorPlanGeometry.wallThickness
        let upperGlowY = FloorPlanGeometry.wallHeight + 0.01
        let lowerGlowY: Float = 0.03

        for segment in boundarySegments {
            appendBar(
                to: &faceMesh,
                segment: segment,
                height: FloorPlanGeometry.wallHeight,
                thickness: thickness + 0.012,
                centerY: FloorPlanGeometry.wallHeight / 2
            )

            for centerY in [upperGlowY, lowerGlowY] {
                appendBar(
                    to: &haloMesh,
                    segment: segment,
                    height: 0.09,
                    thickness: thickness + 0.13,
                    centerY: centerY
                )
                appendBar(
                    to: &midMesh,
                    segment: segment,
                    height: 0.04,
                    thickness: thickness + 0.04,
                    centerY: centerY
                )
                appendBar(
                    to: &coreMesh,
                    segment: segment,
                    height: 0.018,
                    thickness: 0.024,
                    centerY: centerY
                )
            }
        }

        let identity = simd_quatf(angle: 0, axis: SIMD3<Float>(0, 1, 0))
        for point in room.points {
            haloMesh.appendBox(
                center: SIMD3<Float>(point.x, 0.022, point.z),
                size: SIMD3<Float>(thickness + 0.08, 0.022, thickness + 0.08),
                rotation: identity
            )
            coreMesh.appendBox(
                center: SIMD3<Float>(point.x, 0.022, point.z),
                size: SIMD3<Float>(0.024, 0.022, 0.024),
                rotation: identity
            )
        }

        let group = Entity()
        group.name = "room-outline-\(room.id)"
        addMesh(faceMesh, name: "room-face-glow-\(room.id)", material: faceGlowMaterial, to: group)
        addMesh(haloMesh, name: "room-edge-halo-\(room.id)", material: edgeHaloMaterial, to: group)
        addMesh(midMesh, name: "room-edge-mid-\(room.id)", material: edgeMidMaterial, to: group)
        addMesh(coreMesh, name: "room-edge-core-\(room.id)", material: edgeCoreMaterial, to: group)

        outlineGroup.addChild(group)
        roomOutlineGroups[room.id] = group
        return group
    }

    private func appendBar(
        to builder: inout FloorPlanBoxMeshBuilder,
        segment: FloorPlanSegment,
        height: Float,
        thickness: Float,
        centerY: Float
    ) {
        let angle = -atan2(
            segment.end.z - segment.start.z,
            segment.end.x - segment.start.x
        )
        let rotation = simd_quatf(
            angle: angle,
            axis: SIMD3<Float>(0, 1, 0)
        )
        let center = SIMD3<Float>(
            (segment.start.x + segment.end.x) / 2,
            centerY,
            (segment.start.z + segment.end.z) / 2
        )

        builder.appendBox(
            center: center,
            size: SIMD3<Float>(segment.length, height, thickness),
            rotation: rotation
        )
    }

    private func addMesh(
        _ builder: FloorPlanBoxMeshBuilder,
        name: String,
        material: PhysicallyBasedMaterial,
        to parent: Entity
    ) {
        do {
            guard let mesh = try builder.makeMesh(name: name) else { return }
            let entity = ModelEntity(mesh: mesh, materials: [material])
            entity.name = name
            parent.addChild(entity)
        } catch {
            assertionFailure("Failed to generate RealityKit mesh \(name): \(error)")
        }
    }

    private func makeBox(
        name: String,
        size: SIMD3<Float>,
        position: SIMD3<Float>,
        material: PhysicallyBasedMaterial
    ) -> ModelEntity {
        let entity = ModelEntity(
            mesh: Self.unitBoxMesh,
            materials: [material]
        )
        entity.name = name
        entity.position = position
        entity.scale = size
        return entity
    }

    private func makeSphere(
        name: String,
        radius: Float,
        position: SIMD3<Float>,
        material: PhysicallyBasedMaterial
    ) -> ModelEntity {
        let entity = ModelEntity(
            mesh: Self.unitSphereMesh,
            materials: [material]
        )
        entity.name = name
        entity.position = position
        entity.scale = SIMD3<Float>(repeating: radius * 2)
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
        let initialScale = SIMD3<Float>(1, 0.001, 1)
        wallGroup.scale = initialScale
        outlineGroup.scale = initialScale

        var wallTarget = wallGroup.transform
        wallTarget.scale = SIMD3<Float>(repeating: 1)
        wallAnimation = wallGroup.move(
            to: wallTarget,
            relativeTo: rootEntity,
            duration: 1.55,
            timingFunction: .easeOut
        )

        var outlineTarget = outlineGroup.transform
        outlineTarget.scale = SIMD3<Float>(repeating: 1)
        outlineAnimation = outlineGroup.move(
            to: outlineTarget,
            relativeTo: rootEntity,
            duration: 1.55,
            timingFunction: .easeOut
        )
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
