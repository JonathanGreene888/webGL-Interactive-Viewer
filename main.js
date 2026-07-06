import { initBuffers } from "./initialize-buffers.js";

const radius = 4.0;
const theta = 1.0;
const phi = 1.0;

// Point the camera is looking at
let at;
// Direction pointing "up" from the camera's perspective
let up;

// Left edge of the visible area
let left = -4.0;
// Right edge of the visible area
let right = 4.0;
// Bottom edge of the visible area
let bottom = -4.0;
// Top edge of the visible area
let ytop = 4.0;
// Closest distance from camera to render
let near = -10.0;
// Farthest distance from camera to render
let far = 10.0;

const FACE_COUNT = 6;
const DUPLICATE_OFFSET = 3.0;
const HIGHLIGHT_AMOUNT = 0.25;

let objects = [];
let selectedObjectIndex = 0;

const baseFaceColors = [
    [1.0, 1.0, 1.0, 1.0],
    [1.0, 0.0, 0.0, 1.0],
    [0.0, 1.0, 0.0, 1.0],
    [0.0, 0.0, 1.0, 1.0],
    [1.0, 1.0, 0.0, 1.0],
    [1.0, 0.0, 1.0, 1.0],
];

function createObject(position = [0, 0, 0]) {
    return {
        position: [...position],
        faceColors: baseFaceColors.map((color) => [...color]),
        selectedFaceIndex: -1,
    };
}

function hexToRgb(hex) {
  // Convert hex color from the color picker to RGB (0-1 range) for WebGL
  const normalized = hex.replace("#", "");
    const value = normalized.length === 3
        ? normalized.split("").map((char) => char + char).join("")
        : normalized;

    const intValue = parseInt(value, 16);
    return {
        r: ((intValue >> 16) & 255) / 255,
        g: ((intValue >> 8) & 255) / 255,
        b: (intValue & 255) / 255,
    };
}

function rgbToHex(r, g, b) {
  // Convert RGB (0-1 range) back to hex to display in the color picker
  const toHex = (value) => Math.max(0, Math.min(255, Math.round(value * 255))).toString(16).padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function updateSelectionUI() {
  // Update the label and color picker based on current selection
  const label = document.getElementById("selectionLabel");
    const colorPicker = document.getElementById("colorPicker");

    if (!label || !colorPicker) {
        return;
    }

    if (objects.length === 0) {
        label.textContent = "No objects selected";
        colorPicker.value = "#ffffff";
        return;
    }

    const selectedObject = objects[selectedObjectIndex];
    let faceText;
    if (selectedObject.selectedFaceIndex >= 0) {
        faceText = ` • face ${selectedObject.selectedFaceIndex + 1}`;
    } else {
        faceText = " • no face selected";
    }
    label.textContent = `Selected object ${selectedObjectIndex + 1}${faceText}`;

    if (selectedObject.selectedFaceIndex >= 0) {
        const faceColor = selectedObject.faceColors[selectedObject.selectedFaceIndex];
        colorPicker.value = rgbToHex(faceColor[0], faceColor[1], faceColor[2]);
    } else {
        colorPicker.value = "#ffffff";
    }
}

function duplicateCube() {
  // Copy the current object and place it next to the original
  if (objects.length === 0 || objects.length >= 2) {
        return;
    }

    const source = objects[selectedObjectIndex];
    const clone = createObject([source.position[0] + DUPLICATE_OFFSET, source.position[1], source.position[2]]);
    clone.faceColors = source.faceColors.map((color) => [...color]);
    objects.push(clone);
    selectedObjectIndex = objects.length - 1;
    updateSelectionUI();
}

function selectNextCube() {
    if (objects.length === 0) {
        return;
    }

    selectedObjectIndex = (selectedObjectIndex + 1) % objects.length;
    updateSelectionUI();
}

function getFaceColorForObject(object, faceIndex) {
  // Get the color for a face, making it brighter if it's selected
  const baseColor = object.faceColors[faceIndex];
    if (object.selectedFaceIndex === faceIndex) {
        return [
            Math.min(baseColor[0] + HIGHLIGHT_AMOUNT, 1.0),
            Math.min(baseColor[1] + HIGHLIGHT_AMOUNT, 1.0),
            Math.min(baseColor[2] + HIGHLIGHT_AMOUNT, 1.0),
            1.0,
        ];
    }

    return [...baseColor];
}

function buildFaceColorsForObject(object) {
  // Create an array of colors for all 4 vertices of each face
  const colors = [];

    for (let faceIndex = 0; faceIndex < FACE_COUNT; faceIndex += 1) {
        const faceColor = getFaceColorForObject(object, faceIndex);
        for (let vertex = 0; vertex < 4; vertex += 1) {
            colors.push(...faceColor);
        }
    }

    return colors;
}

function getWorldRay(gl, mouseX, mouseY) {
  // Convert mouse position to a ray in 3D space
  const canvas = gl.canvas;
    const x = (mouseX / canvas.width) * 2.0 - 1.0;
    const y = 1.0 - (mouseY / canvas.height) * 2.0;

    const viewMatrix = window.lookAt(window.vec3(
        radius * Math.sin(theta) * Math.cos(phi),
        radius * Math.sin(theta) * Math.sin(phi),
        radius * Math.cos(theta)
    ), at, up);
    const projectionMatrix = window.ortho(left, right, bottom, ytop, near, far);
    const viewProjectionMatrix = window.mult(projectionMatrix, viewMatrix);
    const inverseViewProjection = window.inverse(viewProjectionMatrix);

    const nearClip = window.vec4(x, y, -1.0, 1.0);
    const farClip = window.vec4(x, y, 1.0, 1.0);

    const nearWorld = window.mult(inverseViewProjection, nearClip);
    const farWorld = window.mult(inverseViewProjection, farClip);

    const origin = [nearWorld[0], nearWorld[1], nearWorld[2]];
    const direction = [
        farWorld[0] - nearWorld[0],
        farWorld[1] - nearWorld[1],
        farWorld[2] - nearWorld[2],
    ];

    const length = Math.sqrt(direction[0] * direction[0] + direction[1] * direction[1] + direction[2] * direction[2]);
    return {
        origin,
        direction: [direction[0] / length, direction[1] / length, direction[2] / length],
    };
}

function pickFaceFromClick(gl, mouseX, mouseY) {
  // Figure out which cube face the user clicked on
  const ray = getWorldRay(gl, mouseX, mouseY);
    let bestHit = null;

    objects.forEach((object, objectIndex) => {
        const halfSize = 1.0;
    // Define the 6 faces of the cube with their normals and positions
    const facePlanes = [
            { normal: [1, 0, 0], point: [object.position[0] + halfSize, object.position[1], object.position[2]], faceIndex: 4 },
            { normal: [-1, 0, 0], point: [object.position[0] - halfSize, object.position[1], object.position[2]], faceIndex: 5 },
            { normal: [0, 1, 0], point: [object.position[0], object.position[1] + halfSize, object.position[2]], faceIndex: 2 },
            { normal: [0, -1, 0], point: [object.position[0], object.position[1] - halfSize, object.position[2]], faceIndex: 3 },
            { normal: [0, 0, 1], point: [object.position[0], object.position[1], object.position[2] + halfSize], faceIndex: 0 },
            { normal: [0, 0, -1], point: [object.position[0], object.position[1], object.position[2] - halfSize], faceIndex: 1 },
        ];

        facePlanes.forEach((plane) => {
            const denom = ray.direction[0] * plane.normal[0] + ray.direction[1] * plane.normal[1] + ray.direction[2] * plane.normal[2];
            if (Math.abs(denom) < 1e-6) {
                return;
            }

            const numerator = (plane.point[0] - ray.origin[0]) * plane.normal[0]
                + (plane.point[1] - ray.origin[1]) * plane.normal[1]
                + (plane.point[2] - ray.origin[2]) * plane.normal[2];
            const t = numerator / denom;
            if (t < 0) {
                return;
            }

            const hitPoint = [
                ray.origin[0] + ray.direction[0] * t,
                ray.origin[1] + ray.direction[1] * t,
                ray.origin[2] + ray.direction[2] * t,
            ];

            const dx = Math.abs(hitPoint[0] - plane.point[0]);
            const dy = Math.abs(hitPoint[1] - plane.point[1]);
            const dz = Math.abs(hitPoint[2] - plane.point[2]);
            if (dx > halfSize + 1e-6 || dy > halfSize + 1e-6 || dz > halfSize + 1e-6) {
                return;
            }

            if (!bestHit || t < bestHit.t) {
                bestHit = { objectIndex, faceIndex: plane.faceIndex, t };
            }
        });
    });

    return bestHit;
}

function main() {
    at = window.vec3(0.0, 0.0, 0.0);
    up = window.vec3(0.0, 1.0, 0.0);

    objects = [createObject([0.0, 0.0, 0.0], 1.0)];

    const canvas = document.querySelector("#gl-canvas");
    const gl = canvas.getContext("webgl2");

    if (gl === null) {
        alert("WebGL 2.0 not supported by your browser.");
        return;
    }

    // Vertex shader - runs for each vertex, transforms positions
    const vsSource = `#version 300 es
        in vec4 aPosition;
        in vec4 aColor;
        out vec4 vColor;
        uniform mat4 uModelViewMatrix;
        uniform mat4 uProjectionMatrix;
        void main() {
            vColor = aColor;
            gl_Position = uProjectionMatrix * uModelViewMatrix * aPosition;
        }
    `;

    // Fragment shader - runs for each pixel, sets the color
    const fsSource = `#version 300 es
        precision lowp float;
        in vec4 vColor;
        out vec4 fColor;
        void main() {
            fColor = vColor;
        }
    `;

    const shaderProgram = initShaders(gl, vsSource, fsSource);

    // Store references to shader attributes and uniforms
    const programInfo = {
        program: shaderProgram,
        attribLocations: {
            vertexPosition: gl.getAttribLocation(shaderProgram, "aPosition"),
            vertexColor: gl.getAttribLocation(shaderProgram, "aColor"),
        },
        uniformLocations: {
            projectionMatrix: gl.getUniformLocation(shaderProgram, "uProjectionMatrix"),
            modelViewMatrix: gl.getUniformLocation(shaderProgram, "uModelViewMatrix"),
        },
    };

    const buffers = initBuffers(gl);

    // Update the clipping distance when depth slider changes
    document.getElementById("depthSlider").onchange = function(event) {
        const depth = parseFloat(event.target.value);
        far = depth;
        near = -depth;
    };

    document.getElementById("duplicateCubeButton").onclick = function() {
        // Make a copy of the current cube
        duplicateCube();
        drawScene();
    };
    document.getElementById("selectNextCubeButton").onclick = function() {
        // select the next cube that is clicked on
        selectNextCube();
        drawScene();
    };

    const colorPicker = document.getElementById("colorPicker");
    colorPicker.oninput = function(event) {
        if (objects.length === 0) {
            return;
        }

        const selectedObject = objects[selectedObjectIndex];
        if (selectedObject.selectedFaceIndex < 0) {
            return;
        }

        const rgb = hexToRgb(event.target.value);
        selectedObject.faceColors[selectedObject.selectedFaceIndex] = [rgb.r, rgb.g, rgb.b, 1.0];
        updateSelectionUI();
        drawScene();
    };

    canvas.addEventListener("click", function(event) {
        // Check which cube face was clicked
        const rect = canvas.getBoundingClientRect();
        const mouseX = event.clientX - rect.left;
        const mouseY = event.clientY - rect.top;
        const hit = pickFaceFromClick(gl, mouseX, mouseY);

        if (hit) {
            const selectedObject = objects[hit.objectIndex];
            selectedObject.selectedFaceIndex = hit.faceIndex;
            selectedObjectIndex = hit.objectIndex;
            updateSelectionUI();
            drawScene();
        } else {
            // Show a brief message that no face was selected
            const label = document.getElementById("selectionLabel");
            label.textContent = "No face selected";
            setTimeout(() => {
                updateSelectionUI();
            }, 1500);
        }
    });

    updateSelectionUI();

    function drawScene() {
        gl.clearColor(0.0, 0.0, 0.0, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);

        var eye = window.vec3(
            radius * Math.sin(theta) * Math.cos(phi),
            radius * Math.sin(theta) * Math.sin(phi),
            radius * Math.cos(theta)
        );

        var viewMatrix = window.lookAt(eye, at, up);
        var projectionMatrix = window.ortho(left, right, bottom, ytop, near, far);

        gl.useProgram(programInfo.program);

        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.position);
        gl.vertexAttribPointer(programInfo.attribLocations.vertexPosition, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(programInfo.attribLocations.vertexPosition);

        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.color);
        gl.vertexAttribPointer(programInfo.attribLocations.vertexColor, 4, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(programInfo.attribLocations.vertexColor);

        gl.uniformMatrix4fv(programInfo.uniformLocations.projectionMatrix, false, window.flatten(projectionMatrix));

        for (const object of objects) {
            const colors = buildFaceColorsForObject(object);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffers.color);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(colors), gl.STATIC_DRAW);
            gl.vertexAttribPointer(programInfo.attribLocations.vertexColor, 4, gl.FLOAT, false, 0, 0);

            const modelMatrix = window.translate(object.position[0], object.position[1], object.position[2]);
            const modelViewMatrix = window.mult(viewMatrix, modelMatrix);

            gl.uniformMatrix4fv(programInfo.uniformLocations.modelViewMatrix, false, window.flatten(modelViewMatrix));
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.indices);
            gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0);
        }
    }

    function render() {
        drawScene();
        requestAnimationFrame(render);
    }

    render();
}

window.onload = function() {
    main();
};
