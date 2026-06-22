import { initBuffers } from "./initialize-buffers.js";

// 1. GLOBAL CAMERA & CLIPPING VARIABLES (Declared but safe from immediate math errors)
var radius = 4.0;    
var theta = 1.0; // Changed to 1.0 so the cube is angled nicely right away
var phi = 1.0;       

var at, up;
var left = -2.0;   var right = 2.0;
var bottom = -2.0; var ytop = 2.0;
var near = -10.0;  var far = 10.0; 

function main() { 
    // 2. FIXED: Assign textbook math objects safely after the page finishes loading
    at = window.vec3(0.0, 0.0, 0.0); 
    up = window.vec3(0.0, 1.0, 0.0); 

    const canvas = document.querySelector("#gl-canvas"); 
    const gl = canvas.getContext("webgl2"); 
    
    if (gl === null) { 
        alert("WebGL 2.0 not supported by your browser."); 
        return; 
    } 

    // 3. FIXED: Added modern #version 300 es declaration directly at the top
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

    const fsSource = `#version 300 es
        precision lowp float;
        in vec4 vColor; 
        out vec4 fColor; 
        void main() { 
            fColor = vColor; 
        } 
    `; 

    const shaderProgram = initShaders(gl, vsSource, fsSource); 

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

    // INTERACTIVE SLIDER EVENT LISTENER
    document.getElementById("depthSlider").onchange = function(event) { 
        const depth = parseFloat(event.target.value);
        far = depth;
        near = -depth;
    };

    // The Interactive Render Loop
    function render() { 
        gl.clearColor(0.0, 0.0, 0.0, 1.0); 
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); 
        
        gl.enable(gl.DEPTH_TEST); 
        gl.depthFunc(gl.LEQUAL);

        // Calculate interactive camera point
        var eye = window.vec3(radius * Math.sin(theta) * Math.cos(phi), 
                             radius * Math.sin(theta) * Math.sin(phi), 
                             radius * Math.cos(theta)); 
        
        // Core Textbook View Matrices
        var modelViewMatrix = window.lookAt(eye, at, up); 
        var projectionMatrix = window.ortho(left, right, bottom, ytop, near, far); 

        gl.useProgram(programInfo.program);

        // Bind and pass the vertex positions attribute
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.position);
        gl.vertexAttribPointer(programInfo.attribLocations.vertexPosition, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(programInfo.attribLocations.vertexPosition);

        // Bind and pass the vertex colors attribute
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.color);
        gl.vertexAttribPointer(programInfo.attribLocations.vertexColor, 4, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(programInfo.attribLocations.vertexColor);

        // Flatten matrices and send them down to your shaders
        gl.uniformMatrix4fv(programInfo.uniformLocations.modelViewMatrix, false, window.flatten(modelViewMatrix)); 
        gl.uniformMatrix4fv(programInfo.uniformLocations.projectionMatrix, false, window.flatten(projectionMatrix)); 

        // Connect-the-dots drawing using your element index array
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.indices);
        gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0); 
        
        requestAnimationFrame(render); 
    } 
    
     render();
}

// 4. FIXED: Wrap main call inside onload event to ensure MV.js functions exist first
window.onload = function() {
    main();
};
