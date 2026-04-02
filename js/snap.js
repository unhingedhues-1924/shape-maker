/**
 * Shape Maker - Snap Manager
 * Handles grid snapping and smart guides for shape alignment
 */

const SnapManager = {
    enabled: true,
    gridSize: 20,
    snapThreshold: 8,  // pixels - how close before snapping kicks in
    
    // References
    shapesLayer: null,
    selectionLayer: null,
    
    // Active guides
    guides: [],

    /**
     * Initialize snap manager
     */
    init(shapesLayer, selectionLayer) {
        this.shapesLayer = shapesLayer;
        this.selectionLayer = selectionLayer;
        console.log('📐 Snap Manager initialized');
    },

    /**
     * Toggle snapping on/off
     */
    toggle() {
        this.enabled = !this.enabled;
        this.clearGuides();
        return this.enabled;
    },

    /**
     * Set snapping enabled state
     */
    setEnabled(enabled) {
        this.enabled = enabled;
        if (!enabled) {
            this.clearGuides();
        }
    },

    /**
     * Snap a point to grid and/or other shapes
     * Returns the snapped position and any guides to display
     */
    snapPoint(x, y, excludeShapeId = null) {
        if (!this.enabled) {
            return { x, y, guides: [] };
        }

        let snappedX = x;
        let snappedY = y;
        const newGuides = [];

        // Grid snapping
        const gridSnapX = Math.round(x / this.gridSize) * this.gridSize;
        const gridSnapY = Math.round(y / this.gridSize) * this.gridSize;

        if (Math.abs(x - gridSnapX) < this.snapThreshold) {
            snappedX = gridSnapX;
        }
        if (Math.abs(y - gridSnapY) < this.snapThreshold) {
            snappedY = gridSnapY;
        }

        return { x: snappedX, y: snappedY, guides: newGuides };
    },

    /**
     * Snap a bounding box (for dragging shapes)
     * Checks edges and center against other shapes
     */
    snapBoundingBox(bbox, excludeShapeId = null) {
        if (!this.enabled) {
            return { dx: 0, dy: 0, guides: [] };
        }

        let dx = 0;
        let dy = 0;
        const newGuides = [];

        // Get all other shapes' bounding boxes
        const otherShapes = this.getOtherShapeBounds(excludeShapeId);

        // Points to check on the dragging shape
        const checkPoints = {
            left: bbox.x,
            centerX: bbox.x + bbox.width / 2,
            right: bbox.x + bbox.width,
            top: bbox.y,
            centerY: bbox.y + bbox.height / 2,
            bottom: bbox.y + bbox.height
        };

        // Check against grid first
        const gridSnapResult = this.checkGridSnap(checkPoints);
        if (gridSnapResult.dx !== 0) dx = gridSnapResult.dx;
        if (gridSnapResult.dy !== 0) dy = gridSnapResult.dy;
        newGuides.push(...gridSnapResult.guides);

        // Check against other shapes
        for (const other of otherShapes) {
            const otherPoints = {
                left: other.x,
                centerX: other.x + other.width / 2,
                right: other.x + other.width,
                top: other.y,
                centerY: other.y + other.height / 2,
                bottom: other.y + other.height
            };

            // Check horizontal alignments (left, center, right)
            const hAlignments = [
                { check: 'left', target: 'left' },
                { check: 'left', target: 'right' },
                { check: 'centerX', target: 'centerX' },
                { check: 'right', target: 'left' },
                { check: 'right', target: 'right' }
            ];

            for (const align of hAlignments) {
                const diff = otherPoints[align.target] - checkPoints[align.check];
                if (Math.abs(diff) < this.snapThreshold && dx === 0) {
                    dx = diff;
                    newGuides.push({
                        type: 'vertical',
                        x: otherPoints[align.target],
                        y1: Math.min(bbox.y, other.y) - 20,
                        y2: Math.max(bbox.y + bbox.height, other.y + other.height) + 20
                    });
                }
            }

            // Check vertical alignments (top, center, bottom)
            const vAlignments = [
                { check: 'top', target: 'top' },
                { check: 'top', target: 'bottom' },
                { check: 'centerY', target: 'centerY' },
                { check: 'bottom', target: 'top' },
                { check: 'bottom', target: 'bottom' }
            ];

            for (const align of vAlignments) {
                const diff = otherPoints[align.target] - checkPoints[align.check];
                if (Math.abs(diff) < this.snapThreshold && dy === 0) {
                    dy = diff;
                    newGuides.push({
                        type: 'horizontal',
                        y: otherPoints[align.target],
                        x1: Math.min(bbox.x, other.x) - 20,
                        x2: Math.max(bbox.x + bbox.width, other.x + other.width) + 20
                    });
                }
            }
        }

        return { dx, dy, guides: newGuides };
    },

    /**
     * Check snap against grid
     */
    checkGridSnap(checkPoints) {
        let dx = 0;
        let dy = 0;
        const guides = [];

        // Snap to grid - check left edge and center
        for (const key of ['left', 'centerX', 'right']) {
            const gridX = Math.round(checkPoints[key] / this.gridSize) * this.gridSize;
            const diff = gridX - checkPoints[key];
            if (Math.abs(diff) < this.snapThreshold && dx === 0) {
                dx = diff;
                break;
            }
        }

        // Snap to grid - check top edge and center
        for (const key of ['top', 'centerY', 'bottom']) {
            const gridY = Math.round(checkPoints[key] / this.gridSize) * this.gridSize;
            const diff = gridY - checkPoints[key];
            if (Math.abs(diff) < this.snapThreshold && dy === 0) {
                dy = diff;
                break;
            }
        }

        return { dx, dy, guides };
    },

    /**
     * Get bounding boxes of all shapes except the excluded one
     */
    getOtherShapeBounds(excludeShapeId) {
        const shapes = Array.from(this.shapesLayer.children);
        const bounds = [];

        for (const shape of shapes) {
            if (shape.id === excludeShapeId) continue;
            if (shape.classList.contains('preview-shape')) continue;
            if (shape.classList.contains('pen-path-drawing')) continue;

            try {
                const bbox = shape.getBBox();
                bounds.push({
                    id: shape.id,
                    x: bbox.x,
                    y: bbox.y,
                    width: bbox.width,
                    height: bbox.height
                });
            } catch (e) {
                // Shape might not have valid bbox
            }
        }

        return bounds;
    },

    /**
     * Display snap guides
     */
    showGuides(guides) {
        this.clearGuides();

        for (const guide of guides) {
            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            
            if (guide.type === 'vertical') {
                line.setAttribute('x1', guide.x);
                line.setAttribute('y1', guide.y1);
                line.setAttribute('x2', guide.x);
                line.setAttribute('y2', guide.y2);
            } else {
                line.setAttribute('x1', guide.x1);
                line.setAttribute('y1', guide.y);
                line.setAttribute('x2', guide.x2);
                line.setAttribute('y2', guide.y);
            }

            line.setAttribute('stroke', '#e94560');
            line.setAttribute('stroke-width', '1');
            line.setAttribute('stroke-dasharray', '4,4');
            line.classList.add('snap-guide');
            
            this.selectionLayer.appendChild(line);
            this.guides.push(line);
        }
    },

    /**
     * Clear all snap guides
     */
    clearGuides() {
        for (const guide of this.guides) {
            guide.remove();
        }
        this.guides = [];
        
        // Also remove any leftover guides
        this.selectionLayer.querySelectorAll('.snap-guide').forEach(g => g.remove());
    },

    /**
     * Snap during shape creation (drawing)
     */
    snapDrawing(startX, startY, currentX, currentY) {
        if (!this.enabled) {
            return { x: currentX, y: currentY, guides: [] };
        }

        const guides = [];
        let snappedX = currentX;
        let snappedY = currentY;

        // Grid snap
        const gridX = Math.round(currentX / this.gridSize) * this.gridSize;
        const gridY = Math.round(currentY / this.gridSize) * this.gridSize;

        if (Math.abs(currentX - gridX) < this.snapThreshold) {
            snappedX = gridX;
        }
        if (Math.abs(currentY - gridY) < this.snapThreshold) {
            snappedY = gridY;
        }

        // Also snap to make perfect squares/circles (shift-like behavior for snap)
        const width = Math.abs(currentX - startX);
        const height = Math.abs(currentY - startY);
        
        // If width and height are close, suggest a square
        if (Math.abs(width - height) < this.snapThreshold * 2) {
            const size = Math.max(width, height);
            if (currentX > startX) {
                snappedX = startX + size;
            } else {
                snappedX = startX - size;
            }
            if (currentY > startY) {
                snappedY = startY + size;
            } else {
                snappedY = startY - size;
            }
        }

        // Check other shapes for alignment
        const otherShapes = this.getOtherShapeBounds(null);
        for (const other of otherShapes) {
            // Snap to other shape edges
            const snapTargets = [
                other.x,
                other.x + other.width / 2,
                other.x + other.width,
            ];
            
            for (const target of snapTargets) {
                if (Math.abs(currentX - target) < this.snapThreshold) {
                    snappedX = target;
                    guides.push({
                        type: 'vertical',
                        x: target,
                        y1: Math.min(startY, currentY, other.y) - 10,
                        y2: Math.max(startY, currentY, other.y + other.height) + 10
                    });
                    break;
                }
            }

            const snapTargetsY = [
                other.y,
                other.y + other.height / 2,
                other.y + other.height,
            ];
            
            for (const target of snapTargetsY) {
                if (Math.abs(currentY - target) < this.snapThreshold) {
                    snappedY = target;
                    guides.push({
                        type: 'horizontal',
                        y: target,
                        x1: Math.min(startX, currentX, other.x) - 10,
                        x2: Math.max(startX, currentX, other.x + other.width) + 10
                    });
                    break;
                }
            }
        }

        return { x: snappedX, y: snappedY, guides };
    }
};
