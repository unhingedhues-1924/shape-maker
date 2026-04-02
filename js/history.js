/**
 * Shape Maker - History Manager (Undo/Redo)
 * Manages canvas state history for undo/redo operations
 */

const HistoryManager = {
    undoStack: [],
    redoStack: [],
    maxHistory: 50,
    shapesLayer: null,
    isRestoring: false,

    /**
     * Initialize with reference to shapes layer
     */
    init(shapesLayer) {
        this.shapesLayer = shapesLayer;
        this.setupTouchGestures();
        this.setupKeyboardShortcuts();
        
        // Save initial empty state
        this.saveState();
        
        console.log('📜 History Manager initialized');
    },

    /**
     * Save current state to undo stack
     */
    saveState() {
        if (this.isRestoring) return;
        
        const state = this.shapesLayer.innerHTML;
        
        // Don't save if state hasn't changed
        if (this.undoStack.length > 0 && this.undoStack[this.undoStack.length - 1] === state) {
            return;
        }
        
        this.undoStack.push(state);
        
        // Clear redo stack when new action is performed
        this.redoStack = [];
        
        // Limit history size
        if (this.undoStack.length > this.maxHistory) {
            this.undoStack.shift();
        }
        
        this.updateUI();
    },

    /**
     * Undo last action
     */
    undo() {
        if (this.undoStack.length <= 1) {
            console.log('Nothing to undo');
            return false;
        }
        
        // Move current state to redo stack
        const currentState = this.undoStack.pop();
        this.redoStack.push(currentState);
        
        // Restore previous state
        const previousState = this.undoStack[this.undoStack.length - 1];
        this.restoreState(previousState);
        
        this.updateUI();
        this.showFeedback('Undo');
        return true;
    },

    /**
     * Redo last undone action
     */
    redo() {
        if (this.redoStack.length === 0) {
            console.log('Nothing to redo');
            return false;
        }
        
        // Pop from redo stack and push to undo stack
        const state = this.redoStack.pop();
        this.undoStack.push(state);
        
        // Restore the state
        this.restoreState(state);
        
        this.updateUI();
        this.showFeedback('Redo');
        return true;
    },

    /**
     * Restore a saved state
     */
    restoreState(state) {
        this.isRestoring = true;
        
        // Clear current selection
        if (typeof ToolManager !== 'undefined') {
            ToolManager.clearSelection();
        }
        
        // Restore the shapes
        this.shapesLayer.innerHTML = state;
        
        // Update UI
        if (window.updateLayersList) {
            window.updateLayersList();
        }
        if (window.updateShapeCount) {
            window.updateShapeCount();
        }
        
        this.isRestoring = false;
    },

    /**
     * Setup keyboard shortcuts
     */
    setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            // Don't trigger in input fields
            if (e.target.tagName === 'INPUT') return;
            
            // Ctrl/Cmd + Z = Undo
            if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
                e.preventDefault();
                this.undo();
            }
            
            // Ctrl/Cmd + Shift + Z = Redo (or Ctrl/Cmd + Y)
            if ((e.ctrlKey || e.metaKey) && e.key === 'z' && e.shiftKey) {
                e.preventDefault();
                this.redo();
            }
            if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
                e.preventDefault();
                this.redo();
            }
        });
    },

    /**
     * Setup touch gestures for undo/redo
     * Two finger tap = undo
     * Three finger tap = redo
     */
    setupTouchGestures() {
        let touchStartTime = 0;
        let touchStartPositions = [];
        const tapThreshold = 300; // ms
        const moveThreshold = 20; // pixels
        
        document.addEventListener('touchstart', (e) => {
            touchStartTime = Date.now();
            touchStartPositions = Array.from(e.touches).map(t => ({
                x: t.clientX,
                y: t.clientY
            }));
        }, { passive: true });
        
        document.addEventListener('touchend', (e) => {
            const touchDuration = Date.now() - touchStartTime;
            const touchCount = touchStartPositions.length;
            
            // Check if it was a quick tap
            if (touchDuration > tapThreshold) return;
            
            // Check that fingers didn't move much (it's a tap, not a swipe)
            const endTouches = Array.from(e.changedTouches);
            let moved = false;
            
            for (const touch of endTouches) {
                const startPos = touchStartPositions.find((_, i) => i < touchCount);
                if (startPos) {
                    const dx = Math.abs(touch.clientX - startPos.x);
                    const dy = Math.abs(touch.clientY - startPos.y);
                    if (dx > moveThreshold || dy > moveThreshold) {
                        moved = true;
                        break;
                    }
                }
            }
            
            if (moved) return;
            
            // Two finger tap = undo
            if (touchCount === 2) {
                e.preventDefault();
                this.undo();
            }
            
            // Three finger tap = redo
            if (touchCount === 3) {
                e.preventDefault();
                this.redo();
            }
        });
    },

    /**
     * Show visual feedback for undo/redo
     */
    showFeedback(action) {
        // Create or get feedback element
        let feedback = document.getElementById('historyFeedback');
        if (!feedback) {
            feedback = document.createElement('div');
            feedback.id = 'historyFeedback';
            feedback.style.cssText = `
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background: rgba(0, 0, 0, 0.8);
                color: white;
                padding: 16px 32px;
                border-radius: 12px;
                font-size: 18px;
                font-weight: 600;
                z-index: 10000;
                pointer-events: none;
                opacity: 0;
                transition: opacity 0.2s ease;
            `;
            document.body.appendChild(feedback);
        }
        
        feedback.textContent = action === 'Undo' ? '↩️ Undo' : '↪️ Redo';
        feedback.style.opacity = '1';
        
        setTimeout(() => {
            feedback.style.opacity = '0';
        }, 600);
    },

    /**
     * Update UI elements (could show undo/redo availability)
     */
    updateUI() {
        // Could update button states here if we add undo/redo buttons
        const canUndo = this.undoStack.length > 1;
        const canRedo = this.redoStack.length > 0;
        
        // Dispatch event for UI updates
        window.dispatchEvent(new CustomEvent('historyChange', {
            detail: { canUndo, canRedo }
        }));
    },

    /**
     * Clear all history
     */
    clear() {
        this.undoStack = [];
        this.redoStack = [];
        this.saveState();
    },

    /**
     * Get history stats
     */
    getStats() {
        return {
            undoCount: this.undoStack.length - 1,
            redoCount: this.redoStack.length
        };
    }
};
