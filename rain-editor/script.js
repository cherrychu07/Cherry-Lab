/**
 * ==========================================
 * GLSL SHADER SOURCES (WebGL2 / GLSL 3.00)
 * ==========================================
 */
const vsSource = `#version 300 es
in vec4 aPosition;
out vec2 vUv;
void main() {
    vUv = aPosition.xy * 0.5 + 0.5;
    gl_Position = aPosition;
}`;

const fsSource = `#version 300 es
precision highp float;

out vec4 fragColor;

uniform vec3 iResolution; 
uniform float iTime;
uniform vec4 iMouse;
uniform sampler2D iChannel0;

uniform bool u_hasHeart;
uniform float u_rainAmount; 
uniform float u_fog;        
uniform float u_refraction; 

#define S(a, b, t) smoothstep(a, b, t)

vec3 N13(float p) {
   vec3 p3 = fract(vec3(p) * vec3(.1031,.11369,.13787));
   p3 += dot(p3, p3.yzx + 19.19);
   return fract(vec3((p3.x + p3.y)*p3.z, (p3.x+p3.z)*p3.y, (p3.y+p3.z)*p3.x));
}

float N(float t) {
    return fract(sin(t*12345.564)*7658.76);
}

float Saw(float b, float t) {
	return S(0., b, t)*S(1., b, t);
}

vec2 DropLayer2(vec2 uv, float t) {
    vec2 UV = uv;
    uv.y += t*0.75;
    vec2 a = vec2(6., 1.);
    vec2 grid = a*2.;
    vec2 id = floor(uv*grid);
    
    float colShift = N(id.x); 
    uv.y += colShift;
    
    id = floor(uv*grid);
    vec3 n = N13(id.x*35.2+id.y*2376.1);
    vec2 st = fract(uv*grid)-vec2(.5, 0.0);
    
    float x = n.x-.5;
    
    float y = UV.y*20.;
    float wiggle = sin(y+sin(y));
    x += wiggle*(.5-abs(x))*(n.z-.5);
    x *= .7;
    float ti = fract(t+n.z);
    y = (Saw(.85, ti)-.5)*.9+.5;
    vec2 p = vec2(x, y);
    
    float d = length((st-p)*a.yx);
    float mainDrop = S(.4, .0, d);
    float r = sqrt(S(1., y, st.y));
    float cd = abs(st.x-x);
    float trail = S(.23*r, .15*r*r, cd);
    float trailFront = S(-.02, .02, st.y-y);
    trail *= trailFront*r*r;
    
    y = UV.y;
    float trail2 = S(.2*r, .0, cd);
    float droplets = max(0., (sin(y*(1.-y)*120.)-st.y))*trail2*trailFront*n.z;
    y = fract(y*10.)+(st.y-.5);
    float dd = length(st-vec2(x, y));
    droplets = S(.3, 0., dd);
    float m = mainDrop+droplets*r*trailFront;
    
    return vec2(m, trail);
}

float StaticDrops(vec2 uv, float t) {
	uv *= 40.;
    vec2 id = floor(uv);
    uv = fract(uv)-.5;
    vec3 n = N13(id.x*107.45+id.y*3543.654);
    vec2 p = (n.xy-.5)*.7;
    float d = length(uv-p);
    
    float fade = Saw(.025, fract(t+n.z));
    float c = S(.3, 0., d)*fract(n.z*10.)*fade;
    return c;
}

vec2 Drops(vec2 uv, float t, float l0, float l1, float l2) {
    float s = StaticDrops(uv, t)*l0; 
    vec2 m1 = DropLayer2(uv, t)*l1;
    vec2 m2 = DropLayer2(uv*1.85, t)*l2;
    
    float c = s+m1.x+m2.x;
    c = S(.3, 1., c);
    
    return vec2(c, max(m1.y*l0, m2.y*l1));
}

void main() {
    vec2 fragCoord = gl_FragCoord.xy;
	vec2 uv = (fragCoord.xy-.5*iResolution.xy) / iResolution.y;
    vec2 UV = fragCoord.xy/iResolution.xy;
    vec3 M = iMouse.xyz/iResolution.xyz; 
    
    float T = iTime + M.x*2.0; 
    float t = T * 0.2;
    float heart = 0.0;
    float zoom = 0.0;

    float rainAmount = iMouse.z>0. ? M.y : sin(T*.05)*.3+.7;
    
    float maxBlur = mix(3., 6., rainAmount);
    float minBlur = 2.;
    
    if(u_hasHeart) {
        uv *= 1.2; 
        minBlur = 6.0;
        maxBlur = 7.0;
        
        vec2 hv = uv-vec2(.0, -.1);
        hv.x *= .5;
        hv.y -= sqrt(abs(hv.x))*.5; 
        heart = length(hv);
        heart = S(.4, .2, heart); 
        
        rainAmount = heart; 
        maxBlur -= heart;
        uv *= 1.5;
        t *= 0.25;
    } else {
        zoom = -cos(T*.2);
        uv *= .7+zoom*.3;
    }
    
    if (u_rainAmount >= 0.0) {
        rainAmount = u_hasHeart ? heart * (u_rainAmount * 2.0) : u_rainAmount;
    }
    if (u_fog >= 0.0) {
        maxBlur = u_fog;
        if(u_hasHeart) maxBlur -= heart;
        minBlur = u_fog * 0.4;
    }

    UV = (UV-.5)*(.9+zoom*.1)+.5;
    
    float staticDrops = S(-.5, 1., rainAmount)*2.;
    float layer1 = S(.25, .75, rainAmount);
    float layer2 = S(.0, .5, rainAmount);

    vec2 c = Drops(uv, t, staticDrops, layer1, layer2);
    
    vec2 e = vec2(.001, 0.);
    float cx = Drops(uv+e, t, staticDrops, layer1, layer2).x;
    float cy = Drops(uv+e.yx, t, staticDrops, layer1, layer2).x;
    vec2 n = vec2(cx-c.x, cy-c.x) * u_refraction;
    
    float focus = mix(maxBlur-c.y, minBlur, S(.1, .2, c.x));
    vec3 col = textureLod(iChannel0, UV+n, focus).rgb;
    
    float pt = (T+3.)*.5;
    float colFade = sin(pt*.2)*.5+.5;
    col *= mix(vec3(1.), vec3(.8, .9, 1.3), colFade);
    
    col *= 1.-dot(UV-=.5, UV); 
    
    if(u_hasHeart) {
        col = mix(pow(col, vec3(1.2)), col, heart);
    }
    
    fragColor = vec4(col, 1.0);
}`;

/**
 * ==========================================
 * AUDIO SETUP (Rain Only)
 * ==========================================
 */
const rainAudio = new Audio('https://actions.google.com/sounds/v1/weather/rain_continuous_and_light.ogg');
rainAudio.loop = true;
rainAudio.volume = 0.5;

let soundEnabled = false;

/**
 * ==========================================
 * APP LOGIC & WEBGL SETUP
 * ==========================================
 */
const canvas = document.getElementById('webgl-canvas');
const errorLog = document.getElementById('error-log');
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });

if (!gl) {
    errorLog.style.display = 'block';
    errorLog.innerText = 'WebGL2 is not supported in this browser.';
}

function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error("Shader Error: ", gl.getShaderInfoLog(shader));
        errorLog.style.display = 'block';
        errorLog.innerText = 'Shader compilation failed: \n' + gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        return null;
    }
    return shader;
}

const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vsSource);
const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);

const program = gl.createProgram();
gl.attachShader(program, vertexShader);
gl.attachShader(program, fragmentShader);
gl.linkProgram(program);

if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    errorLog.style.display = 'block';
    errorLog.innerText = 'Program linking failed: \n' + gl.getProgramInfoLog(program);
}

const positionBuffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1.0, -1.0,   1.0, -1.0,  -1.0,  1.0,
    -1.0,  1.0,   1.0, -1.0,   1.0,  1.0
]), gl.STATIC_DRAW);

const posLoc = gl.getAttribLocation(program, 'aPosition');
gl.enableVertexAttribArray(posLoc);
gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

const locResolution = gl.getUniformLocation(program, 'iResolution');
const locTime = gl.getUniformLocation(program, 'iTime');
const locMouse = gl.getUniformLocation(program, 'iMouse');
const locChannel0 = gl.getUniformLocation(program, 'iChannel0');
const locHasHeart = gl.getUniformLocation(program, 'u_hasHeart');
const locRainAmount = gl.getUniformLocation(program, 'u_rainAmount');
const locFog = gl.getUniformLocation(program, 'u_fog');
const locRefract = gl.getUniformLocation(program, 'u_refraction');

const texture = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, texture);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

let currentMedia = null;
let isVideo = false;

function createDefaultTexture() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 1024;
    const ctx = c.getContext('2d');

    const grd = ctx.createLinearGradient(0, 0, 1024, 1024);
    grd.addColorStop(0, '#1a0b2e'); 
    grd.addColorStop(0.5, '#7a284e'); 
    grd.addColorStop(1, '#ff6a00'); 
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 1024, 1024);

    ctx.filter = 'blur(70px)';
    ctx.globalCompositeOperation = 'screen';
    for(let i=0; i<8; i++) {
        ctx.beginPath();
        const x = Math.random() * 1024;
        const y = Math.random() * 1024;
        const r = Math.random() * 200 + 150;
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${Math.random() * 60 + 300}, 80%, 60%, 0.55)`;
        ctx.fill();
    }

    ctx.filter = 'none';
    ctx.globalCompositeOperation = 'overlay';
    const imgData = ctx.getImageData(0,0,1024,1024);
    const data = imgData.data;
    for(let i=0; i<data.length; i+=4) {
        const noise = (Math.random() - 0.5) * 35;
        data[i] += noise;
        data[i+1] += noise;
        data[i+2] += noise;
    }
    ctx.putImageData(imgData, 0, 0);
    return c;
}

function updateTextureToGL(source) {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); 
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
}

currentMedia = createDefaultTexture();
updateTextureToGL(currentMedia);

function resize() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    gl.viewport(0, 0, canvas.width, canvas.height);
}
window.addEventListener('resize', resize);
resize();

let mouse = { x: 0, y: 0, z: 0, w: 0 };
window.addEventListener('mousedown', (e) => { 
    if(e.target.closest('#control-panel') || e.target.closest('#floating-text-box')) return;
    mouse.z = 1; 
    mouse.x = e.clientX * (window.devicePixelRatio || 1); 
    mouse.y = canvas.height - (e.clientY * (window.devicePixelRatio || 1)); 
});
window.addEventListener('mouseup', () => { mouse.z = 0; });
window.addEventListener('mousemove', (e) => {
    if(mouse.z > 0) {
        mouse.x = e.clientX * (window.devicePixelRatio || 1);
        mouse.y = canvas.height - (e.clientY * (window.devicePixelRatio || 1));
    }
});

/**
 * ==========================================
 * TEXT AUTO SCROLL LOGIC
 * ==========================================
 */
const textBody = document.querySelector('.text-body');
let isHoveringText = false;
let scrollPos = 0;

textBody.addEventListener('mouseenter', () => isHoveringText = true);
textBody.addEventListener('mouseleave', () => isHoveringText = false);
textBody.addEventListener('focus', () => isHoveringText = true);
textBody.addEventListener('blur', () => isHoveringText = false);

// 保持手动滚动与自动滚动的数值同步
textBody.addEventListener('scroll', () => {
    if (isHoveringText) {
        scrollPos = textBody.scrollTop;
    }
});

function autoScrollText() {
    // 只有当文本超出框高，且鼠标不在框内悬停/编辑时，才自动滚动
    if (!isHoveringText && textBody.scrollHeight > textBody.clientHeight) {
        scrollPos += 0.3; // 控制滚动速度
        textBody.scrollTop = scrollPos;
        
        // 触底后回到顶部循环
        if (textBody.scrollTop + textBody.clientHeight >= textBody.scrollHeight - 1) {
            scrollPos = 0;
            textBody.scrollTop = 0;
        }
    } else {
        scrollPos = textBody.scrollTop;
    }
    requestAnimationFrame(autoScrollText);
}
autoScrollText(); // 启动滚动监听

/**
 * ==========================================
 * UI & INTERACTION LOGIC
 * ==========================================
 */
const uiState = { heart: true, rain: -0.05, fog: -0.5, refract: 1.0 };
const els = {
    toggleSound: document.getElementById('sound-toggle'),
    toggleHeart: document.getElementById('heart-toggle'),
    sliderRain: document.getElementById('slider-rain'),
    sliderFog: document.getElementById('slider-fog'),
    sliderRefract: document.getElementById('slider-refract'),
    valRain: document.getElementById('val-rain'),
    valFog: document.getElementById('val-fog'),
    valRefract: document.getElementById('val-refract'),
    btnReset: document.getElementById('btn-reset'),
    btnUpload: document.getElementById('btn-upload'),
    fileInput: document.getElementById('file-input'),
    panel: document.getElementById('control-panel'),
    btnClosePanel: document.getElementById('close-panel-btn'),
    btnOpenPanel: document.getElementById('toggle-panel-btn')
};

els.btnClosePanel.addEventListener('click', () => {
    els.panel.classList.add('hidden');
    setTimeout(() => els.btnOpenPanel.style.display = 'block', 300);
});
els.btnOpenPanel.addEventListener('click', () => {
    els.panel.classList.remove('hidden');
    els.btnOpenPanel.style.display = 'none';
});

function syncUIText() {
    els.valRain.innerText = uiState.rain < 0 ? 'Auto' : uiState.rain.toFixed(2);
    els.valFog.innerText = uiState.fog < 0 ? 'Auto' : uiState.fog.toFixed(1);
    els.valRefract.innerText = uiState.refract.toFixed(1);
}

els.toggleSound.addEventListener('change', (e) => {
    soundEnabled = e.target.checked;
    if (soundEnabled) {
        rainAudio.play().catch(err => {
            console.error("Audio playback blocked by browser", err);
            els.toggleSound.checked = false;
            soundEnabled = false;
            alert("需要用户交互才能播放音频，请随便点击一下页面后再试。");
        });
    } else {
        rainAudio.pause();
    }
});

els.toggleHeart.addEventListener('change', e => uiState.heart = e.target.checked);
els.sliderRain.addEventListener('input', e => { uiState.rain = parseFloat(e.target.value); syncUIText(); });
els.sliderFog.addEventListener('input', e => { uiState.fog = parseFloat(e.target.value); syncUIText(); });
els.sliderRefract.addEventListener('input', e => { uiState.refract = parseFloat(e.target.value); syncUIText(); });

els.btnReset.addEventListener('click', () => {
    els.toggleHeart.checked = true;
    els.sliderRain.value = -0.05;
    els.sliderFog.value = -0.5;
    els.sliderRefract.value = 1.0;
    uiState.heart = true; uiState.rain = -0.05; uiState.fog = -0.5; uiState.refract = 1.0;
    syncUIText();
    
    if(isVideo && currentMedia) {
        currentMedia.pause();
        currentMedia.removeAttribute('src');
    }
    isVideo = false;
    currentMedia = createDefaultTexture();
    updateTextureToGL(currentMedia);
});

els.btnUpload.addEventListener('click', () => els.fileInput.click());
els.fileInput.addEventListener('change', e => {
    const file = e.target.files[0];
    if(!file) return;
    
    const url = URL.createObjectURL(file);
    if(isVideo && currentMedia) currentMedia.pause();

    if(file.type.startsWith('video/')) {
        const video = document.createElement('video');
        video.src = url; video.loop = true; video.muted = true; video.playsInline = true;
        video.play().then(() => {
            currentMedia = video; isVideo = true;
        }).catch(err => alert('Video playback prevented: ' + err));
    } else {
        const img = new Image();
        img.src = url;
        img.onload = () => {
            currentMedia = img; isVideo = false;
            updateTextureToGL(currentMedia);
        };
    }
    e.target.value = '';
});

// Dragging Logic
const floatBox = document.getElementById('floating-text-box');
const dragHandle = document.getElementById('drag-handle');
let isDragging = false, startMouseX, startMouseY, startBoxX, startBoxY;

dragHandle.addEventListener('mousedown', e => {
    isDragging = true;
    startMouseX = e.clientX; startMouseY = e.clientY;
    startBoxX = floatBox.offsetLeft; startBoxY = floatBox.offsetTop;
});

document.addEventListener('mousemove', e => {
    if(!isDragging) return;
    floatBox.style.left = (startBoxX + e.clientX - startMouseX) + 'px';
    floatBox.style.top = (startBoxY + e.clientY - startMouseY) + 'px';
});

document.addEventListener('mouseup', () => { isDragging = false; });

/**
 * ==========================================
 * RENDER LOOP
 * ==========================================
 */
let startTime = performance.now();

function render(time) {
    if (!program) return;

    if (isVideo && currentMedia && currentMedia.readyState >= 2) {
        updateTextureToGL(currentMedia);
    }

    gl.useProgram(program);

    const t = (time - startTime) * 0.001;
    gl.uniform1f(locTime, t);
    gl.uniform3f(locResolution, canvas.width, canvas.height, 1.0);
    gl.uniform4f(locMouse, mouse.x, mouse.y, mouse.z, mouse.w);
    
    gl.uniform1i(locHasHeart, uiState.heart ? 1 : 0);
    gl.uniform1f(locRainAmount, uiState.rain);
    gl.uniform1f(locFog, uiState.fog);
    gl.uniform1f(locRefract, uiState.refract);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(locChannel0, 0);

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    requestAnimationFrame(render);
}

requestAnimationFrame(render);
</script>