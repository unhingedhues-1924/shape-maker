/**
 * Shape Maker - Tool Behaviors Module
 * Handles mouse interactions for each tool type
 */

const ToolManager = {
    currentTool: 'select',
    isDrawing: false,
    startX: 0,
    startY: 0,
    previewShape: null,
    selectedShape: null,
    isDragging: false,
    isResizing: false,
    isRotating: false,
    resizeHandle: null,
    dragOffsetX: 0,
    dragOffsetY: 0,
    shapeActionsEl: null,
    
    // For resize/rotate operations
    originalBbox: null,
    rotationStartAngle: 0,
    shapeStartAngle: 0,

    // Pen tool state
    penPath: null,
    penPoints: [],
    penIsDrawing: false,
    penPreviewLine: null,
    penLastControlPoint: null,
    penIsDraggingHandle: false,
    penDragStartPos: null,

    /**
     * Initialize tool manager with canvas reference
     */
    init(canvas, shapesLayer, selectionLayer, getStyles, onShapeCreated, onSelectionChange) {
        this.canvas = canvas;
        this.shapesLayer = shapesLayer;
        this.selectionLayer = selectionLayer;
        this.getStyles = getStyles;
        this.onShapeCreated = onShapeCreated;
        this.onSelectionChange = onSelectionChange;
        this.shapeActionsEl = document.getElementById('shapeActions');

        this.setupEventListeners();
    },

    /**
     * Set the current tool
     */
    setTool(tool) {
        // If switching away from pen tool, finalize any current path
        if (this.currentTool === 'pen' && tool !== 'pen') {
            this.finalizePenPath();
        }
        
        this.currentTool = tool;
        this.clearSelection();
        this.updateCursor();
    },

    /**
     * Update cursor based on current tool
     */
    updateCursor() {
        const cursors = {
            select: 'default',
            rectangle: 'crosshair',
            circle: 'crosshair',
            ellipse: 'crosshair',
            triangle: 'crosshair',
            polygon: 'crosshair',
            star: 'crosshair',
            line: 'crosshair',
            pen: 'crosshair'
        };
        this.canvas.style.cursor = cursors[this.currentTool] || 'crosshair';
    },

    /**
     * Setup all event listeners
     * Uses Pointer Events for unified mouse/touch/stylus support (iPad + Apple Pencil!)
     */
    setupEventListeners() {
        // Pointer events handle mouse, touch, AND stylus in one unified API
        this.canvas.addEventListener('pointerdown', this.handleMouseDown.bind(this));
        this.canvas.addEventListener('pointermove', this.handleMouseMove.bind(this));
        this.canvas.addEventListener('pointerup', this.handleMouseUp.bind(this));
        this.canvas.addEventListener('pointerleave', this.handleMouseLeave.bind(this));
        this.canvas.addEventListener('pointercancel', this.handleMouseLeave.bind(this));
        this.canvas.addEventListener('dblclick', this.handleDoubleClick.bind(this));

        // Keyboard shortcuts
        document.addEventListener('keydown', this.handleKeyDown.bind(this));
    },

    /**
     * Get mouse position relative to SVG canvas
     */
    getMousePosition(event) {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
        };
    },

    /**
     * Handle mouse down
     */
    handleMouseDown(event) {
        const pos = this.getMousePosition(event);
        this.startX = pos.x;
        this.startY = pos.y;

        if (this.currentTool === 'select') {
            this.handleSelectMouseDown(event, pos);
        } else if (this.currentTool === 'pen') {
            this.handlePenMouseDown(event, pos);
        } else {
            this.isDrawing = true;
        }
    },

    /**
     * Handle selection tool mouse down
     */
    handleSelectMouseDown(event, pos) {
        const target = event.target;
        
        // Check if clicking on rotate handle
        if (target.classList.contains('rotate-handle')) {
            this.startRotation(pos);
            return;
        }
        
        // Check if clicking on resize handle
        if (target.classList.contains('selection-handle')) {
            this.startResize(target, pos);
            return;
        }
        
        // Check if clicking on a shape
        if (target.dataset.shapeType) {
            this.selectShape(target);
            this.isDragging = true;
            const bbox = ShapeFactory.getBoundingBox(target);
            this.dragOffsetX = pos.x - bbox.x;
            this.dragOffsetY = pos.y - bbox.y;
            this.canvas.style.cursor = 'move';
        } else if (!target.classList.contains('selection-outline')) {
            this.clearSelection();
        }
    },

    // ===========================================
    // PEN TOOL METHODS
    // ===========================================

    /**
     * Handle pen tool mouse down
     */
    handlePenMouseDown(event, pos) {
        // Check if clicking on the first point to close the path
        if (this.penPoints.length > 2) {
            const firstPoint = this.penPoints[0];
            const distance = Math.sqrt(
                Math.pow(pos.x - firstPoint.x, 2) + 
                Math.pow(pos.y - firstPoint.y, 2)
            );
            
            if (distance < 10) {
                this.closePenPath();
                return;
            }
        }
        
        this.penIsDraggingHandle = true;
        this.penDragStartPos = { ...pos };
        
        // Add new point
        const point = {
            x: pos.x,
            y: pos.y,
            handleIn: null,
            handleOut: null
        };
        
        this.penPoints.push(point);
        this.penIsDrawing = true;
        
        this.updatePenPath();
        this.updatePenAnchors();
    },

    /**
     * Handle pen tool mouse move
     */
    handlePenMouseMove(pos) {
        if (this.penIsDraggingHandle && this.penPoints.length > 0) {
            // Dragging to create bezier handles
            const lastPoint = this.penPoints[this.penPoints.length - 1];
            const dx = pos.x - lastPoint.x;
            const dy = pos.y - lastPoint.y;
            
            // Set handle out (in direction of drag)
            lastPoint.handleOut = { x: pos.x, y: pos.y };
            // Set handle in (opposite direction, for smooth curve)
            lastPoint.handleIn = { x: lastPoint.x - dx, y: lastPoint.y - dy };
            
            this.updatePenPath();
            this.updatePenAnchors();
        } else if (this.penIsDrawing && this.penPoints.length > 0) {
            // Update preview line
            this.updatePenPreview(pos);
        }
    },

    /**
     * Handle pen tool mouse up
     */
    handlePenMouseUp(pos) {
        if (this.penIsDraggingHandle) {
            this.penIsDraggingHandle = false;
            
            // Check if we actually dragged (created a curve) or just clicked
            const lastPoint = this.penPoints[this.penPoints.length - 1];
            if (this.penDragStartPos) {
                const dragDist = Math.sqrt(
                    Math.pow(pos.x - this.penDragStartPos.x, 2) +
                    Math.pow(pos.y - this.penDragStartPos.y, 2)
                );
                
                // If we didn't drag much, it's a corner point (no handles)
                if (dragDist < 5) {
                    lastPoint.handleIn = null;
                    lastPoint.handleOut = null;
                }
            }
            
            this.penDragStartPos = null;
            this.updatePenPath();
            this.updatePenAnchors();
            
            // Save state after adding a point
            if (this.penPoints.length === 1) {
                // First point - create the path element
                this.createPenPathElement();
            }
        }
    },

    /**
     * Create the SVG path element for pen tool
     */
    createPenPathElement() {
        if (this.penPath) return;
        
        const styles = this.getStyles();
        this.penPath = ShapeFactory.createSvgElement('path');
        this.penPath.setAttribute('fill', 'none');
        this.penPath.setAttribute('stroke', styles.strokeEnabled ? styles.stroke : styles.fill);
        this.penPath.setAttribute('stroke-width', styles.strokeWidth || 2);
        this.penPath.setAttribute('opacity', styles.opacity / 100);
        this.penPath.dataset.shapeType = 'path';
        this.penPath.id = ShapeFactory.generateId();
        this.penPath.classList.add('pen-path-drawing');
        
        this.shapesLayer.appendChild(this.penPath);
    },

    /**
     * Update the pen path SVG
     */
    updatePenPath() {
        if (!this.penPath || this.penPoints.length === 0) return;
        
        let d = '';
        
        this.penPoints.forEach((point, index) => {
            if (index === 0) {
                d += `M ${point.x} ${point.y}`;
            } else {
                const prevPoint = this.penPoints[index - 1];
                
                // Check if we have bezier handles
                if (prevPoint.handleOut || point.handleIn) {
                    const cp1 = prevPoint.handleOut || { x: prevPoint.x, y: prevPoint.y };
                    const cp2 = point.handleIn || { x: point.x, y: point.y };
                    d += ` C ${cp1.x} ${cp1.y}, ${cp2.x} ${cp2.y}, ${point.x} ${point.y}`;
                } else {
                    d += ` L ${point.x} ${point.y}`;
                }
            }
        });
        
        this.penPath.setAttribute('d', d);
    },

    /**
     * Update pen preview line (shows where next segment will go)
     */
    updatePenPreview(pos) {
        // Remove old preview
        if (this.penPreviewLine) {
            this.penPreviewLine.remove();
        }
        
        if (this.penPoints.length === 0) return;
        
        const lastPoint = this.penPoints[this.penPoints.length - 1];
        
        this.penPreviewLine = ShapeFactory.createSvgElement('line');
        this.penPreviewLine.setAttribute('x1', lastPoint.x);
        this.penPreviewLine.setAttribute('y1', lastPoint.y);
        this.penPreviewLine.setAttribute('x2', pos.x);
        this.penPreviewLine.setAttribute('y2', pos.y);
        this.penPreviewLine.setAttribute('stroke', '#4A90D9');
        this.penPreviewLine.setAttribute('stroke-width', '1');
        this.penPreviewLine.setAttribute('stroke-dasharray', '5,3');
        this.penPreviewLine.classList.add('pen-preview');
        
        this.selectionLayer.appendChild(this.penPreviewLine);
    },

    /**
     * Update anchor point visuals
     */
    updatePenAnchors() {
        // Remove old anchors (but keep preview line)
        this.selectionLayer.querySelectorAll('.pen-anchor, .pen-handle, .pen-handle-line').forEach(el => el.remove());
        
        this.penPoints.forEach((point, index) => {
            // Draw anchor point
            const anchor = ShapeFactory.createSvgElement('circle');
            anchor.setAttribute('cx', point.x);
            anchor.setAttribute('cy', point.y);
            anchor.setAttribute('r', index === 0 ? 6 : 4);
            anchor.setAttribute('fill', index === 0 ? '#4A90D9' : 'white');
            anchor.setAttribute('stroke', '#4A90D9');
            anchor.setAttribute('stroke-width', '2');
            anchor.classList.add('pen-anchor');
            this.selectionLayer.appendChild(anchor);
            
            // Draw handles if they exist
            if (point.handleIn) {
                this.drawPenHandle(point.x, point.y, point.handleIn.x, point.handleIn.y);
            }
            if (point.handleOut) {
                this.drawPenHandle(point.x, point.y, point.handleOut.x, point.handleOut.y);
            }
        });
    },

    /**
     * Draw a bezier handle
     */
    drawPenHandle(anchorX, anchorY, handleX, handleY) {
        // Handle line
        const line = ShapeFactory.createSvgElement('line');
        line.setAttribute('x1', anchorX);
        line.setAttribute('y1', anchorY);
        line.setAttribute('x2', handleX);
        line.setAttribute('y2', handleY);
        line.setAttribute('stroke', '#4A90D9');
        line.setAttribute('stroke-width', '1');
        line.classList.add('pen-handle-line');
        this.selectionLayer.appendChild(line);
        
        // Handle point
        const handle = ShapeFactory.createSvgElement('circle');
        handle.setAttribute('cx', handleX);
        handle.setAttribute('cy', handleY);
        handle.setAttribute('r', 4);
        handle.setAttribute('fill', '#4A90D9');
        handle.classList.add('pen-handle');
        this.selectionLayer.appendChild(handle);
    },

    /**
     * Close the pen path (connect last point to first)
     */
    closePenPath() {
        if (this.penPoints.length < 3) return;
        
        // Add closing segment to path
        const firstPoint = this.penPoints[0];
        const lastPoint = this.penPoints[this.penPoints.length - 1];
        
        let d = this.penPath.getAttribute('d');
        
        if (lastPoint.handleOut || firstPoint.handleIn) {
            const cp1 = lastPoint.handleOut || { x: lastPoint.x, y: lastPoint.y };
            const cp2 = firstPoint.handleIn || { x: firstPoint.x, y: firstPoint.y };
            d += ` C ${cp1.x} ${cp1.y}, ${cp2.x} ${cp2.y}, ${firstPoint.x} ${firstPoint.y}`;
        } else {
            d += ` L ${firstPoint.x} ${firstPoint.y}`;
        }
        
        d += ' Z';
        this.penPath.setAttribute('d', d);
        
        // Apply fill
        const styles = this.getStyles();
        if (styles.fillEnabled) {
            this.penPath.setAttribute('fill', styles.fill);
        }
        
        this.finalizePenPath();
    },

    /**
     * Finalize pen path (end drawing mode)
     */
    finalizePenPath() {
        if (this.penPath) {
            this.penPath.classList.remove('pen-path-drawing');
            
            // Only keep if we have at least 2 points
            if (this.penPoints.length < 2) {
                this.penPath.remove();
            } else {
                this.onShapeCreated(this.penPath);
                
                // Save history state
                if (typeof HistoryManager !== 'undefined') {
                    HistoryManager.saveState();
                }
            }
        }
        
        // Clean up
        this.penPath = null;
        this.penPoints = [];
        this.penIsDrawing = false;
        
        if (this.penPreviewLine) {
            this.penPreviewLine.remove();
            this.penPreviewLine = null;
        }
        
        // Clear anchor visuals
        this.selectionLayer.querySelectorAll('.pen-anchor, .pen-handle, .pen-handle-line, .pen-preview').forEach(el => el.remove());
    },

    /**
     * Handle double click (finalize pen path without closing)
     */
    handleDoubleClick(event) {
        if (this.currentTool === 'pen' && this.penIsDrawing) {
            // Remove the last point (added by the first click of double-click)
            if (this.penPoints.length > 0) {
                this.penPoints.pop();
                this.updatePenPath();
            }
            this.finalizePenPath();
        }
    },

    // ===========================================
    // ROTATION METHODS
    // ===========================================

    /**
     * Start rotation operation
     */
    startRotation(pos) {
        if (!this.selectedShape) return;
        
        this.isRotating = true;
        const bbox = ShapeFactory.getBoundingBox(this.selectedShape);
        const centerX = bbox.cx;
        const centerY = bbox.cy;
        
        this.rotationStartAngle = Math.atan2(pos.y - centerY, pos.x - centerX);
        
        const transform = this.selectedShape.getAttribute('transform') || '';
        const match = transform.match(/rotate\(([^,)]+)/);
        this.shapeStartAngle = match ? parseFloat(match[1]) : 0;
        
        this.canvas.style.cursor = 'grabbing';
    },

    /**
     * Start resize operation
     */
    startResize(handle, pos) {
        if (!this.selectedShape) return;
        
        this.isResizing = true;
        this.resizeHandle = handle.dataset.handle;
        this.originalBbox = ShapeFactory.getBoundingBox(this.selectedShape);
        this.startX = pos.x;
        this.startY = pos.y;
    },

    /**
     * Handle mouse move
     */
    handleMouseMove(event) {
        const pos = this.getMousePosition(event);

        // Update status bar coordinates
        if (window.updateCoordinates) {
            window.updateCoordinates(pos.x, pos.y);
        }

        if (this.currentTool === 'pen') {
            this.handlePenMouseMove(pos);
        } else if (this.isRotating && this.selectedShape) {
            this.handleRotation(pos);
        } else if (this.isResizing && this.selectedShape) {
            this.handleResize(pos);
        } else if (this.currentTool === 'select' && this.isDragging && this.selectedShape) {
            this.handleDrag(pos);
        } else if (this.isDrawing) {
            this.updatePreview(pos);
        }
    },

    /**
     * Handle rotation during drag
     */
    handleRotation(pos) {
        const bbox = ShapeFactory.getBoundingBox(this.selectedShape);
        const centerX = bbox.cx;
        const centerY = bbox.cy;
        
        const currentAngle = Math.atan2(pos.y - centerY, pos.x - centerX);
        const angleDelta = (currentAngle - this.rotationStartAngle) * (180 / Math.PI);
        
        const newAngle = this.shapeStartAngle + angleDelta;
        
        let transform = this.selectedShape.getAttribute('transform') || '';
        transform = transform.replace(/rotate\([^)]+\)\s*/g, '').trim();
        transform = `rotate(${newAngle}, ${centerX}, ${centerY}) ${transform}`.trim();
        
        this.selectedShape.setAttribute('transform', transform);
        this.selectedShape.dataset.rotation = newAngle;
        
        this.updateSelectionBox();
    },

    /**
     * Handle resize during drag
     */
    handleResize(pos) {
        const dx = pos.x - this.startX;
        const dy = pos.y - this.startY;
        const bbox = this.originalBbox;
        const handle = this.resizeHandle;
        
        let newX = bbox.x;
        let newY = bbox.y;
        let newWidth = bbox.width;
        let newHeight = bbox.height;
        
        switch (handle) {
            case 'nw':
                newX = bbox.x + dx;
                newY = bbox.y + dy;
                newWidth = bbox.width - dx;
                newHeight = bbox.height - dy;
                break;
            case 'ne':
                newY = bbox.y + dy;
                newWidth = bbox.width + dx;
                newHeight = bbox.height - dy;
                break;
            case 'sw':
                newX = bbox.x + dx;
                newWidth = bbox.width - dx;
                newHeight = bbox.height + dy;
                break;
            case 'se':
                newWidth = bbox.width + dx;
                newHeight = bbox.height + dy;
                break;
            case 'n':
                newY = bbox.y + dy;
                newHeight = bbox.height - dy;
                break;
            case 's':
                newHeight = bbox.height + dy;
                break;
            case 'e':
                newWidth = bbox.width + dx;
                break;
            case 'w':
                newX = bbox.x + dx;
                newWidth = bbox.width - dx;
                break;
        }
        
        const minSize = 10;
        if (newWidth < minSize) {
            if (handle.includes('w')) newX = bbox.x + bbox.width - minSize;
            newWidth = minSize;
        }
        if (newHeight < minSize) {
            if (handle.includes('n')) newY = bbox.y + bbox.height - minSize;
            newHeight = minSize;
        }
        
        this.applyResize(newX, newY, newWidth, newHeight);
        this.updateSelectionBox();
        this.positionShapeActions();
    },

    /**
     * Apply resize to the selected shape
     */
    applyResize(newX, newY, newWidth, newHeight) {
        const shape = this.selectedShape;
        const shapeType = shape.dataset.shapeType;
        const bbox = this.originalBbox;
        
        const scaleX = newWidth / bbox.width;
        const scaleY = newHeight / bbox.height;
        
        switch (shapeType) {
            case 'rectangle':
                shape.setAttribute('x', newX);
                shape.setAttribute('y', newY);
                shape.setAttribute('width', newWidth);
                shape.setAttribute('height', newHeight);
                break;
                
            case 'circle':
                const radius = Math.min(newWidth, newHeight) / 2;
                shape.setAttribute('cx', newX + newWidth / 2);
                shape.setAttribute('cy', newY + newHeight / 2);
                shape.setAttribute('r', radius);
                break;
                
            case 'ellipse':
                shape.setAttribute('cx', newX + newWidth / 2);
                shape.setAttribute('cy', newY + newHeight / 2);
                shape.setAttribute('rx', newWidth / 2);
                shape.setAttribute('ry', newHeight / 2);
                break;
                
            case 'line': {
                const x1 = parseFloat(shape.getAttribute('x1'));
                const y1 = parseFloat(shape.getAttribute('y1'));
                const x2 = parseFloat(shape.getAttribute('x2'));
                const y2 = parseFloat(shape.getAttribute('y2'));
                
                shape.setAttribute('x1', newX + (x1 - bbox.x) * scaleX);
                shape.setAttribute('y1', newY + (y1 - bbox.y) * scaleY);
                shape.setAttribute('x2', newX + (x2 - bbox.x) * scaleX);
                shape.setAttribute('y2', newY + (y2 - bbox.y) * scaleY);
                break;
            }
                
            case 'triangle':
            case 'polygon':
            case 'star':
            case 'path':
                if (shape.tagName === 'polygon') {
                    const points = shape.getAttribute('points').split(' ').map(point => {
                        const [px, py] = point.split(',').map(Number);
                        const newPx = newX + (px - bbox.x) * scaleX;
                        const newPy = newY + (py - bbox.y) * scaleY;
                        return `${newPx},${newPy}`;
                    });
                    shape.setAttribute('points', points.join(' '));
                }
                break;
        }
    },

    /**
     * Handle dragging a selected shape
     */
    handleDrag(pos) {
        const bbox = ShapeFactory.getBoundingBox(this.selectedShape);
        let dx = pos.x - this.dragOffsetX - bbox.x;
        let dy = pos.y - this.dragOffsetY - bbox.y;
        
        // Apply snapping
        if (typeof SnapManager !== 'undefined') {
            const newBbox = {
                x: bbox.x + dx,
                y: bbox.y + dy,
                width: bbox.width,
                height: bbox.height
            };
            const snapResult = SnapManager.snapBoundingBox(newBbox, this.selectedShape.id);
            dx += snapResult.dx;
            dy += snapResult.dy;
            SnapManager.showGuides(snapResult.guides);
        }
        
        ShapeFactory.moveShape(this.selectedShape, dx, dy);
        this.updateSelectionBox();
        this.positionShapeActions();
    },

    /**
     * Handle mouse up
     */
    handleMouseUp(event) {
        const pos = this.getMousePosition(event);
        
        if (this.currentTool === 'pen') {
            this.handlePenMouseUp(pos);
            return;
        }
        
        if (this.isRotating) {
            this.isRotating = false;
            this.canvas.style.cursor = 'default';
            // Save history after rotation
            if (typeof HistoryManager !== 'undefined') {
                HistoryManager.saveState();
            }
            return;
        }
        
        if (this.isResizing) {
            this.isResizing = false;
            this.resizeHandle = null;
            this.originalBbox = null;
            // Save history after resize
            if (typeof HistoryManager !== 'undefined') {
                HistoryManager.saveState();
            }
            return;
        }

        if (this.isDragging) {
            // Clear snap guides
            if (typeof SnapManager !== 'undefined') {
                SnapManager.clearGuides();
            }
            this.isDragging = false;
            this.canvas.style.cursor = 'default';
            // Save history after drag
            if (typeof HistoryManager !== 'undefined') {
                HistoryManager.saveState();
            }
            return;
        }

        if (this.isDrawing) {
            this.finishDrawing(pos);
        }
    },

    /**
     * Handle mouse leave
     */
    handleMouseLeave() {
        if (this.isDrawing) {
            this.cancelDrawing();
        }
        this.isDragging = false;
        this.isResizing = false;
        this.isRotating = false;
        this.penIsDraggingHandle = false;
    },

    /**
     * Handle keyboard shortcuts
     */
    handleKeyDown(event) {
        const toolShortcuts = {
            'v': 'select',
            'r': 'rectangle',
            'c': 'circle',
            'e': 'ellipse',
            't': 'triangle',
            'p': 'pen',  // P is now pen tool!
            'y': 'polygon', // Moved polygon to Y
            's': 'star',
            'l': 'line'
        };

        if (event.target.tagName === 'INPUT') return;

        // Escape to cancel pen path or clear selection
        if (event.key === 'Escape') {
            if (this.currentTool === 'pen' && this.penIsDrawing) {
                this.finalizePenPath();
                return;
            }
            if (this.isDrawing) {
                this.cancelDrawing();
            } else {
                this.clearSelection();
            }
            return;
        }

        // Enter to finalize pen path
        if (event.key === 'Enter' && this.currentTool === 'pen' && this.penIsDrawing) {
            this.finalizePenPath();
            return;
        }

        const tool = toolShortcuts[event.key.toLowerCase()];
        if (tool) {
            this.setTool(tool);
            if (window.updateToolUI) {
                window.updateToolUI(tool);
            }
            return;
        }

        // Delete selected shape
        if ((event.key === 'Delete' || event.key === 'Backspace') && this.selectedShape) {
            event.preventDefault();
            this.deleteSelectedShape();
        }

        // Duplicate with Ctrl/Cmd + D
        if ((event.ctrlKey || event.metaKey) && event.key === 'd' && this.selectedShape) {
            event.preventDefault();
            this.duplicateSelectedShape();
        }

        // Rotate with [ and ] keys
        if (event.key === '[' && this.selectedShape) {
            event.preventDefault();
            this.rotateSelectedShape(-15);
        }
        if (event.key === ']' && this.selectedShape) {
            event.preventDefault();
            this.rotateSelectedShape(15);
        }
    },

    /**
     * Update preview shape while drawing
     */
    updatePreview(pos) {
        if (this.previewShape) {
            this.previewShape.remove();
        }

        // Apply snapping to drawing
        let snappedPos = pos;
        if (typeof SnapManager !== 'undefined') {
            const snapResult = SnapManager.snapDrawing(this.startX, this.startY, pos.x, pos.y);
            snappedPos = { x: snapResult.x, y: snapResult.y };
            SnapManager.showGuides(snapResult.guides);
        }

        const styles = this.getStyles();
        const width = snappedPos.x - this.startX;
        const height = snappedPos.y - this.startY;

        switch (this.currentTool) {
            case 'rectangle':
                this.previewShape = ShapeFactory.createRectangle(
                    this.startX, this.startY, width, height, styles
                );
                break;

            case 'circle': {
                const radius = Math.sqrt(width * width + height * height);
                this.previewShape = ShapeFactory.createCircle(
                    this.startX, this.startY, radius, styles
                );
                break;
            }

            case 'ellipse':
                this.previewShape = ShapeFactory.createEllipse(
                    this.startX, this.startY, Math.abs(width), Math.abs(height), styles
                );
                break;

            case 'line':
                this.previewShape = ShapeFactory.createLine(
                    this.startX, this.startY, snappedPos.x, snappedPos.y, styles
                );
                break;

                this.previewShape = ShapeFactory.createLine(
                    this.startX, this.startY, finalPos.x, finalPos.y, styles
                );
                break;

            case 'triangle':
                this.previewShape = ShapeFactory.createTriangle(
                    Math.min(this.startX, pos.x),
                    Math.min(this.startY, pos.y),
                    Math.abs(width),
                    Math.abs(height),
                    styles
                );
                break;

            case 'polygon': {
                const radius = Math.sqrt(width * width + height * height);
                const sides = parseInt(document.getElementById('polygonSides').value) || 6;
                this.previewShape = ShapeFactory.createPolygon(
                    this.startX, this.startY, radius, sides, styles
                );
                break;
            }

            case 'star': {
                const outerRadius = Math.sqrt(width * width + height * height);
                const points = parseInt(document.getElementById('starPoints').value) || 5;
                const innerRatio = parseInt(document.getElementById('starInner').value) || 50;
                this.previewShape = ShapeFactory.createStar(
                    this.startX, this.startY, outerRadius, points, innerRatio, styles
                );
                break;
            }
        }

        if (this.previewShape) {
            this.previewShape.classList.add('preview-shape');
            this.shapesLayer.appendChild(this.previewShape);
        }
    },

    /**
     * Finish drawing and create final shape
     */
    finishDrawing(pos) {
        this.isDrawing = false;

        // Clear snap guides
        if (typeof SnapManager !== 'undefined') {
            SnapManager.clearGuides();
        }

        if (this.previewShape) {
            this.previewShape.remove();
            this.previewShape = null;
        }

        // Apply snapping to final position
        let finalPos = pos;
        if (typeof SnapManager !== 'undefined') {
            const snapResult = SnapManager.snapDrawing(this.startX, this.startY, pos.x, pos.y);
            finalPos = { x: snapResult.x, y: snapResult.y };
        }

        const styles = this.getStyles();
        const width = finalPos.x - this.startX;
        const height = finalPos.y - this.startY;

        const minSize = 5;
        if (Math.abs(width) < minSize && Math.abs(height) < minSize && this.currentTool !== 'line') {
            return;
        }

        let shape;

        switch (this.currentTool) {
            case 'rectangle':
                shape = ShapeFactory.createRectangle(
                    this.startX, this.startY, width, height, styles
                );
                break;

            case 'circle': {
                const radius = Math.sqrt(width * width + height * height);
                if (radius < minSize) return;
                shape = ShapeFactory.createCircle(
                    this.startX, this.startY, radius, styles
                );
                break;
            }

            case 'ellipse':
                shape = ShapeFactory.createEllipse(
                    this.startX, this.startY, Math.abs(width), Math.abs(height), styles
                );
                break;

            case 'line': {
                const lineLength = Math.sqrt(width * width + height * height);
                if (lineLength < minSize) return;
                shape = ShapeFactory.createLine(
                    this.startX, this.startY, finalPos.x, finalPos.y, styles
                );
                break;
            }

            case 'triangle':
                shape = ShapeFactory.createTriangle(
                    Math.min(this.startX, pos.x),
                    Math.min(this.startY, pos.y),
                    Math.abs(width),
                    Math.abs(height),
                    styles
                );
                break;

            case 'polygon': {
                const radius = Math.sqrt(width * width + height * height);
                if (radius < minSize) return;
                const sides = parseInt(document.getElementById('polygonSides').value) || 6;
                shape = ShapeFactory.createPolygon(
                    this.startX, this.startY, radius, sides, styles
                );
                break;
            }

            case 'star': {
                const outerRadius = Math.sqrt(width * width + height * height);
                if (outerRadius < minSize) return;
                const points = parseInt(document.getElementById('starPoints').value) || 5;
                const innerRatio = parseInt(document.getElementById('starInner').value) || 50;
                shape = ShapeFactory.createStar(
                    this.startX, this.startY, outerRadius, points, innerRatio, styles
                );
                break;
            }
        }

        if (shape) {
            this.shapesLayer.appendChild(shape);
            this.onShapeCreated(shape);
            
            // Save history state
            if (typeof HistoryManager !== 'undefined') {
                HistoryManager.saveState();
            }
        }
    },

    /**
     * Cancel current drawing operation
     */
    cancelDrawing() {
        this.isDrawing = false;
        if (this.previewShape) {
            this.previewShape.remove();
            this.previewShape = null;
        }
    },

    /**
     * Select a shape
     */
    selectShape(shape) {
        this.clearSelection();
        this.selectedShape = shape;
        this.updateSelectionBox();
        this.showShapeActions();
        this.onSelectionChange(shape);
    },

    /**
     * Clear selection
     */
    clearSelection() {
        this.selectedShape = null;
        this.selectionLayer.innerHTML = '';
        this.hideShapeActions();
        this.onSelectionChange(null);
    },

    /**
     * Show shape action buttons
     */
    showShapeActions() {
        if (this.shapeActionsEl) {
            this.shapeActionsEl.style.display = 'flex';
            this.positionShapeActions();
        }
    },

    /**
     * Hide shape action buttons
     */
    hideShapeActions() {
        if (this.shapeActionsEl) {
            this.shapeActionsEl.style.display = 'none';
        }
    },

    /**
     * Position shape actions relative to selected shape
     */
    positionShapeActions() {
        if (!this.selectedShape || !this.shapeActionsEl) return;

        const bbox = ShapeFactory.getBoundingBox(this.selectedShape);
        const canvasRect = this.canvas.getBoundingClientRect();
        const canvasArea = this.canvas.closest('.canvas-area');
        const canvasAreaRect = canvasArea.getBoundingClientRect();

        const actionsWidth = this.shapeActionsEl.offsetWidth || 90;
        const actionsHeight = this.shapeActionsEl.offsetHeight || 44;
        
        let left = canvasRect.left - canvasAreaRect.left + bbox.x + bbox.width + 16;
        let top = canvasRect.top - canvasAreaRect.top + bbox.y;

        if (left + actionsWidth > canvasAreaRect.width - 10) {
            left = canvasRect.left - canvasAreaRect.left + bbox.x - actionsWidth - 16;
        }

        left = Math.max(10, left);
        top = Math.max(10, Math.min(top, canvasAreaRect.height - actionsHeight - 10));

        this.shapeActionsEl.style.left = `${left}px`;
        this.shapeActionsEl.style.top = `${top}px`;
    },

    /**
     * Update selection box with resize handles and rotate handle
     */
    updateSelectionBox() {
        if (!this.selectedShape) return;

        this.selectionLayer.innerHTML = '';
        const bbox = ShapeFactory.getBoundingBox(this.selectedShape);
        const padding = 4;

        // Selection outline
        const outline = ShapeFactory.createSvgElement('rect');
        outline.setAttribute('x', bbox.x - padding);
        outline.setAttribute('y', bbox.y - padding);
        outline.setAttribute('width', bbox.width + padding * 2);
        outline.setAttribute('height', bbox.height + padding * 2);
        outline.classList.add('selection-outline');
        this.selectionLayer.appendChild(outline);

        // Resize handles
        const handleSize = 8;
        const handles = [
            { x: bbox.x - padding, y: bbox.y - padding, cursor: 'nw', handle: 'nw' },
            { x: bbox.x + bbox.width / 2, y: bbox.y - padding, cursor: 'n', handle: 'n' },
            { x: bbox.x + bbox.width + padding, y: bbox.y - padding, cursor: 'ne', handle: 'ne' },
            { x: bbox.x + bbox.width + padding, y: bbox.y + bbox.height / 2, cursor: 'e', handle: 'e' },
            { x: bbox.x + bbox.width + padding, y: bbox.y + bbox.height + padding, cursor: 'se', handle: 'se' },
            { x: bbox.x + bbox.width / 2, y: bbox.y + bbox.height + padding, cursor: 's', handle: 's' },
            { x: bbox.x - padding, y: bbox.y + bbox.height + padding, cursor: 'sw', handle: 'sw' },
            { x: bbox.x - padding, y: bbox.y + bbox.height / 2, cursor: 'w', handle: 'w' }
        ];

        handles.forEach(h => {
            const handle = ShapeFactory.createSvgElement('rect');
            handle.setAttribute('x', h.x - handleSize / 2);
            handle.setAttribute('y', h.y - handleSize / 2);
            handle.setAttribute('width', handleSize);
            handle.setAttribute('height', handleSize);
            handle.dataset.handle = h.handle;
            handle.classList.add('selection-handle', h.cursor);
            this.selectionLayer.appendChild(handle);
        });

        // Rotate handle
        const rotateHandleDistance = 30;
        const rotateHandleY = bbox.y - padding - rotateHandleDistance;
        const rotateHandleX = bbox.x + bbox.width / 2;

        const rotateLine = ShapeFactory.createSvgElement('line');
        rotateLine.setAttribute('x1', rotateHandleX);
        rotateLine.setAttribute('y1', bbox.y - padding);
        rotateLine.setAttribute('x2', rotateHandleX);
        rotateLine.setAttribute('y2', rotateHandleY + 8);
        rotateLine.classList.add('rotate-line');
        this.selectionLayer.appendChild(rotateLine);

        const rotateHandle = ShapeFactory.createSvgElement('circle');
        rotateHandle.setAttribute('cx', rotateHandleX);
        rotateHandle.setAttribute('cy', rotateHandleY);
        rotateHandle.setAttribute('r', 10);
        rotateHandle.classList.add('rotate-handle');
        this.selectionLayer.appendChild(rotateHandle);

        const rotateIcon = ShapeFactory.createSvgElement('text');
        rotateIcon.setAttribute('x', rotateHandleX);
        rotateIcon.setAttribute('y', rotateHandleY + 4);
        rotateIcon.setAttribute('text-anchor', 'middle');
        rotateIcon.setAttribute('font-size', '12');
        rotateIcon.setAttribute('fill', '#4A90D9');
        rotateIcon.classList.add('rotate-icon');
        rotateIcon.textContent = '↻';
        this.selectionLayer.appendChild(rotateIcon);
    },

    /**
     * Delete the currently selected shape
     */
    deleteSelectedShape() {
        if (this.selectedShape) {
            const shape = this.selectedShape;
            this.clearSelection();
            shape.remove();
            
            if (typeof HistoryManager !== 'undefined') {
                HistoryManager.saveState();
            }
            if (window.updateLayersList) {
                window.updateLayersList();
            }
            if (window.updateShapeCount) {
                window.updateShapeCount();
            }
        }
    },

    /**
     * Duplicate the currently selected shape
     */
    duplicateSelectedShape() {
        if (this.selectedShape) {
            const clone = ShapeFactory.cloneShape(this.selectedShape, 20, 20);
            this.shapesLayer.appendChild(clone);
            this.selectShape(clone);
            this.onShapeCreated(clone);
            
            if (typeof HistoryManager !== 'undefined') {
                HistoryManager.saveState();
            }
        }
    },

    /**
     * Rotate the currently selected shape by angle
     */
    rotateSelectedShape(angle = 15) {
        if (this.selectedShape) {
            ShapeFactory.rotateShape(this.selectedShape, angle);
            this.updateSelectionBox();
            this.positionShapeActions();
            
            if (typeof HistoryManager !== 'undefined') {
                HistoryManager.saveState();
            }
        }
    },

    /**
     * Get the currently selected shape
     */
    getSelectedShape() {
        return this.selectedShape;
    }
};
