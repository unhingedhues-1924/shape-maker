/**
 * Shape Maker - Main Application Controller
 * Orchestrates the vector graphics editor
 */

const App = {
    // DOM References
    canvas: null,
    shapesLayer: null,
    selectionLayer: null,

    // UI Elements
    elements: {},

    // Drag-and-drop state for layers
    dragState: {
        draggingItem: null,
        dragOverItem: null
    },

    /**
     * Initialize the application
     */
    init() {
        this.cacheElements();
        this.setupToolManager();
        this.setupHistoryManager();
        this.setupSnapManager();
        this.setupEventListeners();
        this.setupGlobalHelpers();
        this.updateUI();

        console.log('✨ Shape Maker initialized!');
    },

    /**
     * Cache DOM element references
     */
    cacheElements() {
        // Canvas elements
        this.canvas = document.getElementById('canvas');
        this.shapesLayer = document.getElementById('shapesLayer');
        this.selectionLayer = document.getElementById('selectionLayer');

        // Tool buttons
        this.elements.toolBtns = document.querySelectorAll('.tool-btn');

        // Style controls
        this.elements.fillColor = document.getElementById('fillColor');
        this.elements.fillEnabled = document.getElementById('fillEnabled');
        this.elements.strokeColor = document.getElementById('strokeColor');
        this.elements.strokeEnabled = document.getElementById('strokeEnabled');
        this.elements.strokeWeight = document.getElementById('strokeWeight');
        this.elements.strokeWeightValue = document.getElementById('strokeWeightValue');
        this.elements.opacity = document.getElementById('opacity');
        this.elements.opacityValue = document.getElementById('opacityValue');

        // Shape-specific controls
        this.elements.polygonSides = document.getElementById('polygonSides');
        this.elements.polygonSidesValue = document.getElementById('polygonSidesValue');
        this.elements.starPoints = document.getElementById('starPoints');
        this.elements.starPointsValue = document.getElementById('starPointsValue');
        this.elements.starInner = document.getElementById('starInner');
        this.elements.starInnerValue = document.getElementById('starInnerValue');

        // Action buttons (toolbar)
        this.elements.undoBtn = document.getElementById('undoBtn');
        this.elements.redoBtn = document.getElementById('redoBtn');
        this.elements.snapBtn = document.getElementById('snapBtn');
        this.elements.deleteBtn = document.getElementById('deleteBtn');
        this.elements.clearBtn = document.getElementById('clearBtn');
        this.elements.exportBtn = document.getElementById('exportBtn');

        // Shape action buttons (floating)
        this.elements.duplicateBtn = document.getElementById('duplicateBtn');
        this.elements.deleteShapeBtn = document.getElementById('deleteShapeBtn');

        // Layer controls
        this.elements.layersList = document.getElementById('layersList');
        this.elements.bringForward = document.getElementById('bringForward');
        this.elements.sendBackward = document.getElementById('sendBackward');
        this.elements.bringToFront = document.getElementById('bringToFront');
        this.elements.sendToBack = document.getElementById('sendToBack');
        this.elements.mergeDown = document.getElementById('mergeDown');

        // Status bar
        this.elements.statusTool = document.getElementById('statusTool');
        this.elements.statusCoords = document.getElementById('statusCoords');
        this.elements.statusShapes = document.getElementById('statusShapes');

        // Selected shape info
        this.elements.selectedInfo = document.getElementById('selectedInfo');
        this.elements.selectedType = document.getElementById('selectedType');
        this.elements.selectedPos = document.getElementById('selectedPos');
        this.elements.selectedSize = document.getElementById('selectedSize');
    },

    /**
     * Setup the tool manager
     */
    setupToolManager() {
        ToolManager.init(
            this.canvas,
            this.shapesLayer,
            this.selectionLayer,
            this.getCurrentStyles.bind(this),
            this.handleShapeCreated.bind(this),
            this.handleSelectionChange.bind(this)
        );
    },

    /**
     * Setup the history manager for undo/redo
     */
    setupSnapManager() {
        SnapManager.init(this.shapesLayer, this.selectionLayer);
    },

    /**
     * Setup the history manager for undo/redo
     */
    setupHistoryManager() {
        HistoryManager.init(this.shapesLayer);
    },

    /**
     * Setup all event listeners
     */
    setupEventListeners() {
        // Tool selection
        this.elements.toolBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const tool = btn.dataset.tool;
                this.selectTool(tool);
            });
        });

        // Style control updates
        this.elements.strokeWeight.addEventListener('input', () => {
            this.elements.strokeWeightValue.textContent = this.elements.strokeWeight.value;
            this.updateSelectedShapeStyles();
        });

        this.elements.opacity.addEventListener('input', () => {
            this.elements.opacityValue.textContent = this.elements.opacity.value;
            this.updateSelectedShapeStyles();
        });

        this.elements.polygonSides.addEventListener('input', () => {
            this.elements.polygonSidesValue.textContent = this.elements.polygonSides.value;
        });

        this.elements.starPoints.addEventListener('input', () => {
            this.elements.starPointsValue.textContent = this.elements.starPoints.value;
        });

        this.elements.starInner.addEventListener('input', () => {
            this.elements.starInnerValue.textContent = this.elements.starInner.value;
        });

        // Color changes
        [this.elements.fillColor, this.elements.strokeColor].forEach(el => {
            el.addEventListener('input', () => this.updateSelectedShapeStyles());
        });

        // Enable/disable checkboxes
        [this.elements.fillEnabled, this.elements.strokeEnabled].forEach(el => {
            el.addEventListener('change', () => this.updateSelectedShapeStyles());
        });

        // Undo/Redo buttons
        if (this.elements.undoBtn) {
            this.elements.undoBtn.addEventListener('click', () => {
                HistoryManager.undo();
            });
        }

        // Snap toggle button
        if (this.elements.snapBtn) {
            this.elements.snapBtn.addEventListener('click', () => {
                const enabled = SnapManager.toggle();
                this.elements.snapBtn.classList.toggle('active', enabled);
            });
        }

        if (this.elements.redoBtn) {
            this.elements.redoBtn.addEventListener('click', () => {
                HistoryManager.redo();
            });
        }

        // Toolbar action buttons
        this.elements.deleteBtn.addEventListener('click', () => {
            ToolManager.deleteSelectedShape();
        });

        this.elements.clearBtn.addEventListener('click', () => {
            this.clearCanvas();
        });

        this.elements.exportBtn.addEventListener('click', () => {
            this.exportSVG();
        });

        // Floating shape action buttons
        if (this.elements.duplicateBtn) {
            this.elements.duplicateBtn.addEventListener('click', () => {
                ToolManager.duplicateSelectedShape();
            });
        }

        if (this.elements.deleteShapeBtn) {
            this.elements.deleteShapeBtn.addEventListener('click', () => {
                ToolManager.deleteSelectedShape();
            });
        }

        // Layer controls
        this.elements.bringForward.addEventListener('click', () => this.moveLayer('forward'));
        this.elements.sendBackward.addEventListener('click', () => this.moveLayer('backward'));
        this.elements.bringToFront.addEventListener('click', () => this.moveLayer('front'));
        this.elements.sendToBack.addEventListener('click', () => this.moveLayer('back'));

        // Merge down button
        if (this.elements.mergeDown) {
            this.elements.mergeDown.addEventListener('click', () => this.mergeDown());
        }
    },

    /**
     * Setup global helper functions for cross-module communication
     */
    setupGlobalHelpers() {
        window.updateCoordinates = (x, y) => {
            this.elements.statusCoords.textContent = `X: ${Math.round(x)}, Y: ${Math.round(y)}`;
        };

        window.updateToolUI = (tool) => {
            this.selectTool(tool);
        };

        window.updateLayersList = () => {
            this.updateLayersList();
        };

        window.updateShapeCount = () => {
            this.updateShapeCount();
        };
    },

    /**
     * Select a tool
     */
    selectTool(tool) {
        // Update UI
        this.elements.toolBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tool === tool);
        });

        // Update tool manager
        ToolManager.setTool(tool);

        // Update status bar
        const toolNames = {
            select: 'Select',
            rectangle: 'Rectangle',
            circle: 'Circle',
            ellipse: 'Ellipse',
            triangle: 'Triangle',
            polygon: 'Polygon',
            star: 'Star',
            line: 'Line',
            pen: 'Pen'
        };
        this.elements.statusTool.textContent = `Tool: ${toolNames[tool] || tool}`;
    },

    /**
     * Get current style settings
     */
    getCurrentStyles() {
        return {
            fill: this.elements.fillColor.value,
            fillEnabled: this.elements.fillEnabled.checked,
            stroke: this.elements.strokeColor.value,
            strokeEnabled: this.elements.strokeEnabled.checked,
            strokeWidth: parseInt(this.elements.strokeWeight.value),
            opacity: parseInt(this.elements.opacity.value)
        };
    },

    /**
     * Handle shape created event
     */
    handleShapeCreated(shape) {
        this.updateLayersList();
        this.updateShapeCount();
    },

    /**
     * Handle selection change event
     */
    handleSelectionChange(shape) {
        if (shape) {
            const info = ShapeFactory.getShapeInfo(shape);
            this.elements.selectedInfo.style.display = 'block';
            this.elements.selectedType.textContent = info.type;
            this.elements.selectedPos.textContent = `${info.x}, ${info.y}`;
            this.elements.selectedSize.textContent = `${info.width} × ${info.height}`;

            // Update style controls to match selected shape
            if (info.fill && info.fill !== 'none') {
                this.elements.fillColor.value = info.fill;
                this.elements.fillEnabled.checked = true;
            } else {
                this.elements.fillEnabled.checked = false;
            }

            if (info.stroke && info.stroke !== 'none') {
                this.elements.strokeColor.value = info.stroke;
                this.elements.strokeEnabled.checked = true;
                this.elements.strokeWeight.value = parseInt(info.strokeWidth) || 2;
                this.elements.strokeWeightValue.textContent = this.elements.strokeWeight.value;
            } else {
                this.elements.strokeEnabled.checked = false;
            }

            if (info.opacity) {
                const opacityPercent = Math.round(parseFloat(info.opacity) * 100);
                this.elements.opacity.value = opacityPercent;
                this.elements.opacityValue.textContent = opacityPercent;
            }
        } else {
            this.elements.selectedInfo.style.display = 'none';
        }

        this.updateLayersList();
    },

    /**
     * Update selected shape styles
     */
    updateSelectedShapeStyles() {
        const shape = ToolManager.getSelectedShape();
        if (shape) {
            ShapeFactory.updateShapeStyles(shape, this.getCurrentStyles());
        }
    },

    /**
     * Update the layers list with drag-and-drop support
     */
    updateLayersList() {
        const shapes = Array.from(this.shapesLayer.children);
        const selectedShape = ToolManager.getSelectedShape();

        if (shapes.length === 0) {
            this.elements.layersList.innerHTML = '<p class="empty-state">No shapes yet</p>';
            return;
        }

        // Build layers list (reverse order - top layer first)
        const html = shapes.slice().reverse().map((shape, index) => {
            const info = ShapeFactory.getShapeInfo(shape);
            const icon = ShapeFactory.getShapeIcon(shape.dataset.shapeType);
            const isSelected = shape === selectedShape;

            return `
                <div class="layer-item ${isSelected ? 'selected' : ''}" 
                     data-shape-id="${shape.id}" 
                     draggable="true">
                    <span class="drag-handle">⋮⋮</span>
                    <span class="layer-icon">${icon}</span>
                    <span class="layer-name">${info.type} ${shapes.length - index}</span>
                </div>
            `;
        }).join('');

        this.elements.layersList.innerHTML = html;

        // Add click and drag handlers to layer items
        this.elements.layersList.querySelectorAll('.layer-item').forEach(item => {
            // Click to select
            item.addEventListener('click', (e) => {
                if (e.target.classList.contains('drag-handle')) return;
                const shapeId = item.dataset.shapeId;
                const shape = document.getElementById(shapeId);
                if (shape) {
                    this.selectTool('select');
                    ToolManager.selectShape(shape);
                }
            });

            // Drag start
            item.addEventListener('dragstart', (e) => {
                this.dragState.draggingItem = item;
                item.classList.add('dragging');
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', item.dataset.shapeId);
            });

            // Drag end
            item.addEventListener('dragend', () => {
                item.classList.remove('dragging');
                this.clearDragOverStyles();
                this.dragState.draggingItem = null;
            });

            // Drag over
            item.addEventListener('dragover', (e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                
                if (item === this.dragState.draggingItem) return;

                this.clearDragOverStyles();
                
                const rect = item.getBoundingClientRect();
                const midpoint = rect.top + rect.height / 2;
                
                if (e.clientY < midpoint) {
                    item.classList.add('drag-over');
                } else {
                    item.classList.add('drag-over-below');
                }
                
                this.dragState.dragOverItem = item;
            });

            // Drag leave
            item.addEventListener('dragleave', () => {
                item.classList.remove('drag-over', 'drag-over-below');
            });

            // Drop
            item.addEventListener('drop', (e) => {
                e.preventDefault();
                
                if (item === this.dragState.draggingItem) return;

                const draggedShapeId = e.dataTransfer.getData('text/plain');
                const targetShapeId = item.dataset.shapeId;
                
                const draggedShape = document.getElementById(draggedShapeId);
                const targetShape = document.getElementById(targetShapeId);
                
                if (draggedShape && targetShape) {
                    const rect = item.getBoundingClientRect();
                    const midpoint = rect.top + rect.height / 2;
                    
                    if (e.clientY < midpoint) {
                        targetShape.after(draggedShape);
                    } else {
                        targetShape.before(draggedShape);
                    }
                    
                    this.updateLayersList();
                    
                    // Save history after layer reorder
                    HistoryManager.saveState();
                }

                this.clearDragOverStyles();
            });
        });
    },

    /**
     * Clear drag-over styles from all items
     */
    clearDragOverStyles() {
        this.elements.layersList.querySelectorAll('.layer-item').forEach(item => {
            item.classList.remove('drag-over', 'drag-over-below');
        });
    },

    /**
     * Update shape count in status bar
     */
    updateShapeCount() {
        const count = this.shapesLayer.children.length;
        this.elements.statusShapes.textContent = `Shapes: ${count}`;
    },

    /**
     * Move selected shape in layer order
     */
    moveLayer(direction) {
        const shape = ToolManager.getSelectedShape();
        if (!shape) return;

        const shapes = Array.from(this.shapesLayer.children);
        const index = shapes.indexOf(shape);

        switch (direction) {
            case 'forward':
                if (index < shapes.length - 1) {
                    shape.nextSibling.after(shape);
                }
                break;
            case 'backward':
                if (index > 0) {
                    shapes[index - 1].before(shape);
                }
                break;
            case 'front':
                this.shapesLayer.appendChild(shape);
                break;
            case 'back':
                this.shapesLayer.insertBefore(shape, this.shapesLayer.firstChild);
                break;
        }

        this.updateLayersList();
        HistoryManager.saveState();
    },

    /**
     * Merge selected shape with the one below it
     */
    mergeDown() {
        const selectedShape = ToolManager.getSelectedShape();
        if (!selectedShape) {
            alert('Please select a shape first.');
            return;
        }

        const shapes = Array.from(this.shapesLayer.children);
        const index = shapes.indexOf(selectedShape);

        if (index === 0) {
            alert('No layer below to merge with.');
            return;
        }

        const shapeBelow = shapes[index - 1];

        // Create merged group
        const mergedGroup = ShapeFactory.mergeShapes(selectedShape, shapeBelow);

        // Insert the merged group where the bottom shape was
        shapeBelow.before(mergedGroup);

        // Remove original shapes
        ToolManager.clearSelection();
        selectedShape.remove();
        shapeBelow.remove();

        // Select the new merged group
        ToolManager.selectShape(mergedGroup);

        this.updateLayersList();
        this.updateShapeCount();
        HistoryManager.saveState();
    },

    /**
     * Clear all shapes from canvas
     */
    clearCanvas() {
        if (this.shapesLayer.children.length === 0) return;

        if (confirm('Clear all shapes? This cannot be undone.')) {
            ToolManager.clearSelection();
            this.shapesLayer.innerHTML = '';
            this.updateLayersList();
            this.updateShapeCount();
            HistoryManager.saveState();
        }
    },

    /**
     * Export canvas as SVG file
     */
    exportSVG() {
        // Clone the SVG
        const svgClone = this.canvas.cloneNode(true);

        // Remove grid and selection layers from export
        const grid = svgClone.querySelector('#gridBackground');
        const selection = svgClone.querySelector('#selectionLayer');
        if (grid) grid.remove();
        if (selection) selection.remove();

        // Remove defs if empty after grid removal
        const defs = svgClone.querySelector('defs');
        if (defs && defs.children.length === 0) defs.remove();

        // Add white background
        const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        bg.setAttribute('width', '100%');
        bg.setAttribute('height', '100%');
        bg.setAttribute('fill', 'white');
        svgClone.insertBefore(bg, svgClone.firstChild);

        // Serialize and download
        const serializer = new XMLSerializer();
        const svgString = serializer.serializeToString(svgClone);
        const blob = new Blob([svgString], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);

        const link = document.createElement('a');
        link.href = url;
        link.download = `shape-maker-${Date.now()}.svg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    },

    /**
     * Update initial UI state
     */
    updateUI() {
        this.updateShapeCount();
        this.elements.strokeWeightValue.textContent = this.elements.strokeWeight.value;
        this.elements.opacityValue.textContent = this.elements.opacity.value;
        this.elements.polygonSidesValue.textContent = this.elements.polygonSides.value;
        this.elements.starPointsValue.textContent = this.elements.starPoints.value;
        this.elements.starInnerValue.textContent = this.elements.starInner.value;
    }
};

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => App.init());
