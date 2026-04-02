/**
 * Shape Maker - Shape Creation & Manipulation Module
 * Handles SVG shape generation for all supported geometric shapes
 */

const ShapeFactory = {
    /**
     * Generate a unique ID for shapes
     */
    generateId() {
        return `shape-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    },

    /**
     * Apply common attributes to any shape element
     */
    applyStyles(element, styles) {
        const { fill, fillEnabled, stroke, strokeEnabled, strokeWidth, opacity } = styles;
        
        element.setAttribute('fill', fillEnabled ? fill : 'none');
        element.setAttribute('stroke', strokeEnabled ? stroke : 'none');
        element.setAttribute('stroke-width', strokeEnabled ? strokeWidth : 0);
        element.setAttribute('opacity', opacity / 100);
        
        return element;
    },

    /**
     * Create an SVG element with namespace
     */
    createSvgElement(tagName) {
        return document.createElementNS('http://www.w3.org/2000/svg', tagName);
    },

    /**
     * Create a rectangle
     */
    createRectangle(x, y, width, height, styles) {
        const rect = this.createSvgElement('rect');
        rect.setAttribute('x', Math.min(x, x + width));
        rect.setAttribute('y', Math.min(y, y + height));
        rect.setAttribute('width', Math.abs(width));
        rect.setAttribute('height', Math.abs(height));
        rect.dataset.shapeType = 'rectangle';
        rect.id = this.generateId();
        
        return this.applyStyles(rect, styles);
    },

    /**
     * Create a circle
     */
    createCircle(cx, cy, radius, styles) {
        const circle = this.createSvgElement('circle');
        circle.setAttribute('cx', cx);
        circle.setAttribute('cy', cy);
        circle.setAttribute('r', Math.abs(radius));
        circle.dataset.shapeType = 'circle';
        circle.id = this.generateId();
        
        return this.applyStyles(circle, styles);
    },

    /**
     * Create an ellipse
     */
    createEllipse(cx, cy, rx, ry, styles) {
        const ellipse = this.createSvgElement('ellipse');
        ellipse.setAttribute('cx', cx);
        ellipse.setAttribute('cy', cy);
        ellipse.setAttribute('rx', Math.abs(rx));
        ellipse.setAttribute('ry', Math.abs(ry));
        ellipse.dataset.shapeType = 'ellipse';
        ellipse.id = this.generateId();
        
        return this.applyStyles(ellipse, styles);
    },

    /**
     * Create a line
     */
    createLine(x1, y1, x2, y2, styles) {
        const line = this.createSvgElement('line');
        line.setAttribute('x1', x1);
        line.setAttribute('y1', y1);
        line.setAttribute('x2', x2);
        line.setAttribute('y2', y2);
        line.dataset.shapeType = 'line';
        line.id = this.generateId();
        
        // Lines don't have fill, only stroke
        const lineStyles = { ...styles, fillEnabled: false, strokeEnabled: true };
        if (!lineStyles.stroke || lineStyles.stroke === 'none') {
            lineStyles.stroke = styles.fill || '#000000';
        }
        
        return this.applyStyles(line, lineStyles);
    },

    /**
     * Create a triangle (equilateral-ish based on bounding box)
     */
    createTriangle(x, y, width, height, styles) {
        const polygon = this.createSvgElement('polygon');
        
        // Calculate triangle points from bounding box
        const x1 = x + width / 2;  // Top center
        const y1 = y;
        const x2 = x;              // Bottom left
        const y2 = y + height;
        const x3 = x + width;      // Bottom right
        const y3 = y + height;
        
        polygon.setAttribute('points', `${x1},${y1} ${x2},${y2} ${x3},${y3}`);
        polygon.dataset.shapeType = 'triangle';
        polygon.id = this.generateId();
        
        return this.applyStyles(polygon, styles);
    },

    /**
     * Create a regular polygon with n sides
     */
    createPolygon(cx, cy, radius, sides, styles) {
        const polygon = this.createSvgElement('polygon');
        const points = [];
        
        for (let i = 0; i < sides; i++) {
            // Start from top (-90 degrees) and go clockwise
            const angle = (i * 2 * Math.PI / sides) - Math.PI / 2;
            const px = cx + radius * Math.cos(angle);
            const py = cy + radius * Math.sin(angle);
            points.push(`${px},${py}`);
        }
        
        polygon.setAttribute('points', points.join(' '));
        polygon.dataset.shapeType = 'polygon';
        polygon.dataset.sides = sides;
        polygon.id = this.generateId();
        
        return this.applyStyles(polygon, styles);
    },

    /**
     * Create a star shape
     */
    createStar(cx, cy, outerRadius, points, innerRadiusRatio, styles) {
        const polygon = this.createSvgElement('polygon');
        const starPoints = [];
        const innerRadius = outerRadius * (innerRadiusRatio / 100);
        
        for (let i = 0; i < points * 2; i++) {
            const angle = (i * Math.PI / points) - Math.PI / 2;
            const radius = i % 2 === 0 ? outerRadius : innerRadius;
            const px = cx + radius * Math.cos(angle);
            const py = cy + radius * Math.sin(angle);
            starPoints.push(`${px},${py}`);
        }
        
        polygon.setAttribute('points', starPoints.join(' '));
        polygon.dataset.shapeType = 'star';
        polygon.dataset.points = points;
        polygon.dataset.innerRatio = innerRadiusRatio;
        polygon.id = this.generateId();
        
        return this.applyStyles(polygon, styles);
    },

    /**
     * Get the bounding box of a shape
     */
    getBoundingBox(shape) {
        const bbox = shape.getBBox();
        return {
            x: bbox.x,
            y: bbox.y,
            width: bbox.width,
            height: bbox.height,
            cx: bbox.x + bbox.width / 2,
            cy: bbox.y + bbox.height / 2
        };
    },

    /**
     * Get shape info for display
     */
    getShapeInfo(shape) {
        const bbox = this.getBoundingBox(shape);
        const type = shape.dataset.shapeType || shape.tagName;
        
        return {
            id: shape.id,
            type: type.charAt(0).toUpperCase() + type.slice(1),
            x: Math.round(bbox.x),
            y: Math.round(bbox.y),
            width: Math.round(bbox.width),
            height: Math.round(bbox.height),
            fill: shape.getAttribute('fill'),
            stroke: shape.getAttribute('stroke'),
            strokeWidth: shape.getAttribute('stroke-width'),
            opacity: shape.getAttribute('opacity')
        };
    },

    /**
     * Get icon for shape type
     */
    getShapeIcon(shapeType) {
        const icons = {
            rectangle: '▢',
            circle: '○',
            ellipse: '⬭',
            line: '╱',
            triangle: '△',
            polygon: '⬡',
            star: '☆',
            path: '✒',
            group: '⊞'
        };
        return icons[shapeType] || '◇';
    },

    /**
     * Clone a shape
     */
    cloneShape(shape, offsetX = 10, offsetY = 10) {
        const clone = shape.cloneNode(true);
        clone.id = this.generateId();
        
        // Offset the clone based on shape type
        const shapeType = shape.dataset.shapeType;
        
        switch (shapeType) {
            case 'rectangle':
                clone.setAttribute('x', parseFloat(shape.getAttribute('x')) + offsetX);
                clone.setAttribute('y', parseFloat(shape.getAttribute('y')) + offsetY);
                break;
            case 'circle':
            case 'ellipse':
                clone.setAttribute('cx', parseFloat(shape.getAttribute('cx')) + offsetX);
                clone.setAttribute('cy', parseFloat(shape.getAttribute('cy')) + offsetY);
                break;
            case 'line':
                clone.setAttribute('x1', parseFloat(shape.getAttribute('x1')) + offsetX);
                clone.setAttribute('y1', parseFloat(shape.getAttribute('y1')) + offsetY);
                clone.setAttribute('x2', parseFloat(shape.getAttribute('x2')) + offsetX);
                clone.setAttribute('y2', parseFloat(shape.getAttribute('y2')) + offsetY);
                break;
            case 'triangle':
            case 'polygon':
            case 'star':
                const points = shape.getAttribute('points').split(' ').map(point => {
                    const [x, y] = point.split(',');
                    return `${parseFloat(x) + offsetX},${parseFloat(y) + offsetY}`;
                });
                clone.setAttribute('points', points.join(' '));
                break;
            case 'group':
                // For groups, we need to translate via transform
                const currentTransform = clone.getAttribute('transform') || '';
                clone.setAttribute('transform', `translate(${offsetX}, ${offsetY}) ${currentTransform}`.trim());
                break;
        }
        
        return clone;
    },

    /**
     * Move a shape by delta
     */
    moveShape(shape, dx, dy) {
        const shapeType = shape.dataset.shapeType;
        
        switch (shapeType) {
            case 'rectangle':
                shape.setAttribute('x', parseFloat(shape.getAttribute('x')) + dx);
                shape.setAttribute('y', parseFloat(shape.getAttribute('y')) + dy);
                break;
            case 'circle':
            case 'ellipse':
                shape.setAttribute('cx', parseFloat(shape.getAttribute('cx')) + dx);
                shape.setAttribute('cy', parseFloat(shape.getAttribute('cy')) + dy);
                break;
            case 'line':
                shape.setAttribute('x1', parseFloat(shape.getAttribute('x1')) + dx);
                shape.setAttribute('y1', parseFloat(shape.getAttribute('y1')) + dy);
                shape.setAttribute('x2', parseFloat(shape.getAttribute('x2')) + dx);
                shape.setAttribute('y2', parseFloat(shape.getAttribute('y2')) + dy);
                break;
            case 'triangle':
            case 'polygon':
            case 'star':
                const points = shape.getAttribute('points').split(' ').map(point => {
                    const [x, y] = point.split(',');
                    return `${parseFloat(x) + dx},${parseFloat(y) + dy}`;
                });
                shape.setAttribute('points', points.join(' '));
                break;
            case 'group':
                // For groups, update transform
                const currentTransform = shape.getAttribute('transform') || '';
                const translateMatch = currentTransform.match(/translate\(([^)]+)\)/);
                let tx = 0, ty = 0;
                if (translateMatch) {
                    const parts = translateMatch[1].split(/[,\s]+/);
                    tx = parseFloat(parts[0]) || 0;
                    ty = parseFloat(parts[1]) || 0;
                }
                let newTransform = currentTransform.replace(/translate\([^)]+\)\s*/g, '').trim();
                newTransform = `translate(${tx + dx}, ${ty + dy}) ${newTransform}`.trim();
                shape.setAttribute('transform', newTransform);
                break;
        }
    },

    /**
     * Update shape styles
     */
    updateShapeStyles(shape, styles) {
        this.applyStyles(shape, styles);
    },

    /**
     * Rotate a shape by a given angle (in degrees)
     */
    rotateShape(shape, angleDelta) {
        const bbox = this.getBoundingBox(shape);
        const cx = bbox.cx;
        const cy = bbox.cy;
        
        // Get existing rotation or start from 0
        const currentTransform = shape.getAttribute('transform') || '';
        const rotateMatch = currentTransform.match(/rotate\(([^)]+)\)/);
        let currentAngle = 0;
        
        if (rotateMatch) {
            const parts = rotateMatch[1].split(/[,\s]+/);
            currentAngle = parseFloat(parts[0]) || 0;
        }
        
        const newAngle = currentAngle + angleDelta;
        
        // Build new transform (preserve other transforms like translate if any)
        let newTransform = currentTransform.replace(/rotate\([^)]+\)\s*/g, '').trim();
        newTransform = `rotate(${newAngle}, ${cx}, ${cy}) ${newTransform}`.trim();
        
        shape.setAttribute('transform', newTransform);
        shape.dataset.rotation = newAngle;
    },

    /**
     * Merge two shapes into a single group
     * Creates a group containing both shapes
     */
    mergeShapes(topShape, bottomShape) {
        const group = this.createSvgElement('g');
        group.id = this.generateId();
        group.dataset.shapeType = 'group';
        
        // Clone both shapes into the group
        const bottomClone = bottomShape.cloneNode(true);
        const topClone = topShape.cloneNode(true);
        
        // Remove IDs from clones to avoid duplicates
        bottomClone.removeAttribute('id');
        topClone.removeAttribute('id');
        
        group.appendChild(bottomClone);
        group.appendChild(topClone);
        
        return group;
    }
};

// Freeze the factory to prevent modifications
Object.freeze(ShapeFactory);
