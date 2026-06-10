const API_URL = "https://script.google.com/macros/s/AKfycbzJpqdv5oRZ_3zqPYhVg74-3ofnrzMHdLgYtmaO3P7hxvw4WnETFOJynDj3W3UghIYL/exec";

let playerName = "", playerPos = { x: window.innerWidth/2, y: window.innerHeight/2 };
let velocity = { x: 0, y: 0 }, keys = {}, hp = 3, fragments = 0, inventory = [], isPaused = true;
let targetNPC = null, defeatedIDs = [];
let npcs = []; 
let isLoopRunning = false;
let playerDirection = 1; 

// 後台紀錄變數
let startTime = 0; 
let wrongAttempts = 0; 
let wrongNpcIds = [];  
let correctNpcIds = []; 

const strategyMap = {
    "1": { need: null, get: "silver_axe", itemName: "銀斧頭" },
    "3": { need: "silver_axe", get: "medusa_head", itemName: "梅杜莎頭" },
    "8": { need: "medusa_head", get: "red_potion", itemName: "紅魔法藥水" },
    "6": { need: null, get: "trident", itemName: "三叉戟" },
    "9": { need: "trident", get: "tooth", itemName: "牙齒" },
    "10": { need: "tooth", get: "charm", itemName: "詛咒符" },
    "5": { need: null, get: "serpent_eye", itemName: "海蛇眼睛" },
    "4": { need: "serpent_eye", get: "song", itemName: "美人魚歌聲" },
    "7": { need: "song", get: "tachi", itemName: "太刀" },
    "2": { need: ["red_potion", "charm", "tachi"], get: null }
};

// 前導故事設定
let currentStorySlide = 0;
const storySlides = [
    {
        title: "📜 航海日誌：詛咒之源",
        text: "「那是傳說中被神明遺忘的詛咒海域...」<br><br>身為探險家，你握著拼湊出的地圖線索，闖入了亞特蘭提斯海域。然而這裡已被大祭司降下詛咒，狂暴的守護者正虎視眈眈..."
    },
    {
        title: "🧭 航行指南：生存之道",
        text: "<b>【操控小船】</b>：使用鍵盤的 <b>W、A、S、D</b> 或 <b>方向鍵</b> 在大海上航行。<br><br><b>【尋找弱點】</b>：海上共有10個守護者，其中有 3 個完全沒有防備，可以直接開戰。請先擊敗牠們以獲得初始道具！"
    },
    {
        title: "🎒 策略機制：食物鏈克制",
        text: "<b>【道具克制】</b>：當你碰撞到強大怪獸時，必須點擊 <b>🎒工具包</b> 選擇正確的神器來克制。若不幸答錯題目，將會遭到海怪反擊而扣除生命！<br><br><b>【最終霸主】</b>：集齊三樣傳說神器後，才能解除海圖封鎖，挑戰終極大祭司！"
    }
];

function playSnd(id) { const s = document.getElementById(id); if(s) { s.currentTime=0; s.play().catch(e=>{}); } }

function startGame() {
    const input = document.getElementById('player-name-input');
    if (input.value.trim() === "") return alert("請留下名號，冒險者！");
    playerName = input.value;
    document.getElementById('display-name').innerText = playerName;
    
    document.getElementById('start-overlay').classList.add('hidden');
    
    // 開啟前導故事
    currentStorySlide = 0;
    document.getElementById('story-overlay').classList.remove('hidden');
    updateStorySlide();
}

function updateStorySlide() {
    const slide = storySlides[currentStorySlide];
    document.getElementById('story-title').innerHTML = slide.title;
    document.getElementById('story-content').innerHTML = slide.text;
    
    const btn = document.getElementById('story-next-btn');
    if (currentStorySlide === storySlides.length - 1) {
        btn.innerHTML = "揚帆出發！ ⚓";
    } else {
        btn.innerHTML = "下一頁 ➔";
    }
}

function nextStorySlide() {
    if (currentStorySlide < storySlides.length - 1) {
        currentStorySlide++;
        updateStorySlide();
    } else {
        // 故事結束，正式啟動遊戲與音樂
        document.getElementById('story-overlay').classList.add('hidden');
        document.getElementById('hud').classList.remove('hidden');
        
        const bgm = document.getElementById('bgm');
        if(bgm) { bgm.volume = 0.5; bgm.play().catch(e=>console.log("BGM autoplay prevented")); }
        
        startTime = Date.now();
        isPaused = false; 
        window.focus(); 
        initData();
    }
}

async function initData() {
    try {
        const res = await fetch(API_URL);
        const data = await res.json();
        const unique = data.filter((v,i,a)=>a.findIndex(t=>t.id===v.id)===i && v.id<=10);
        npcs = unique.map(item => ({...item, x: Math.random()*(window.innerWidth-200)+100, y: Math.random()*(window.innerHeight-200)+100, active: true}));
        renderNPCs(); 
        
        if (!isLoopRunning) {
            isLoopRunning = true;
            requestAnimationFrame(gameLoop);
        }
    } catch(err) {
        console.error("資料讀取異常:", err);
    }
}

function renderNPCs() {
    document.querySelectorAll('.npc').forEach(el => el.remove());
    npcs.forEach(npc => {
        const div = document.createElement('div');
        div.className = 'npc'; div.id = `npc-${npc.id}`;
        div.style.left = (npc.x-40)+'px'; div.style.top = (npc.y-40)+'px';
        div.style.backgroundImage = `url('assets/npc${npc.id}.png')`;
        document.getElementById('world').appendChild(div);
    });
}

window.onkeydown = (e) => { if(!isPaused) keys[e.key.toLowerCase()] = true; };
window.onkeyup = (e) => { keys[e.key.toLowerCase()] = false; };

function gameLoop() {
    if (!isPaused) {
        if (keys['w'] || keys['arrowup']) velocity.y -= 0.8;
        if (keys['s'] || keys['arrowdown']) velocity.y += 0.8;
        if (keys['a'] || keys['arrowleft']) { velocity.x -= 0.8; playerDirection = -1; }
        if (keys['d'] || keys['arrowright']) { velocity.x += 0.8; playerDirection = 1; }
        
        velocity.x *= 0.95; velocity.y *= 0.95;
        playerPos.x += velocity.x; playerPos.y += velocity.y;
        playerPos.x = Math.max(0, Math.min(window.innerWidth-100, playerPos.x));
        playerPos.y = Math.max(0, Math.min(window.innerHeight-100, playerPos.y));
        
        const p = document.getElementById('player');
        p.style.left = playerPos.x+'px';
        p.style.top = playerPos.y+'px';
        p.style.transform = `scaleX(${playerDirection})`; 
        
        checkCollision();
    }
    requestAnimationFrame(gameLoop);
}

function checkCollision() {
    npcs.forEach(npc => {
        if (!npc.active) return;
        if (Math.hypot(playerPos.x+50-npc.x, playerPos.y+50-npc.y) < 60) {
            
            isPaused = true; velocity = {x:0, y:0}; keys = {}; targetNPC = npc;
            const config = strategyMap[npc.id];
            
            document.getElementById('npc-title').innerText = npc.npcName;
            document.getElementById('npc-avatar').style.backgroundImage = `url('assets/npc${npc.id}.png')`;
            document.getElementById('npc-text').innerText = npc.intro;
            document.getElementById('dialog-overlay').classList.remove('hidden');

            const optDiv = document.getElementById('quiz-options');
            optDiv.innerHTML = "";

            if (npc.id == 2) {
                const hasAll = ["red_potion", "charm", "tachi"].every(n => inventory.some(i => i.id === n));
                if (hasAll) {
                    inventory.forEach(i => {
                        if(["red_potion", "charm", "tachi"].includes(i.id)) i.used = true;
                    });
                    showQuiz(npc);
                } else {
                    optDiv.innerHTML = `<p style="color:red; font-weight:bold; font-size:22px; padding: 20px;">⚠️ 警告：還沒搜集到攻擊祭司的3個傳說道具前，請勿越級打怪！請按撤退。</p>`;
                }
            } else if (!config.need) {
                showQuiz(npc);
            } else if (inventory.some(i => i.id === config.need)) {
                optDiv.innerHTML = `<button onclick="toggleInventory()">開啟工具包對應道具開戰！</button>`;
            } else {
                const needName = strategyMap[Object.keys(strategyMap).find(k=>strategyMap[k].get === config.need)].itemName;
                optDiv.innerHTML = `<p style="color:red; font-weight:bold; font-size:22px;">你需要【${needName}】才能攻擊！</p>`;
            }
        }
    });
}

function showQuiz(npc) {
    const optDiv = document.getElementById('quiz-options');
    optDiv.innerHTML = `<p style="font-weight:bold; font-size:22px; color:#432818; margin-bottom:15px;">${npc.question}</p>`;
    ['a','b','c','d'].forEach(l => {
        const b = document.createElement('button');
        b.innerText = `${l.toUpperCase()}. ${npc[l]}`;
        b.onclick = () => handleAnswer(l, npc);
        optDiv.appendChild(b);
    });
}

function handleAnswer(choice, npc) {
    const isCorrect = choice.toUpperCase() === npc.answer.toString().trim().toUpperCase();
    if (isCorrect) {
        playSnd('snd-correct');
        fragments++;
        defeatedIDs.push(npc.id.toString());
        if (!correctNpcIds.includes(npc.id)) correctNpcIds.push(npc.id);
        
        document.getElementById('score-bar').innerText = `${fragments} / 10`;

        const rewardId = strategyMap[npc.id].get;
        document.getElementById('dialog-overlay').classList.add('hidden');

        if (rewardId) {
            // 一般守護者掉落道具
            inventory.push({ id: rewardId, name: strategyMap[npc.id].itemName, used: false });
            document.getElementById('reward-item-name').innerText = strategyMap[npc.id].itemName;
            document.getElementById('reward-icon-box').innerHTML = `<img src="assets/${rewardId}.png">`;
            document.getElementById('reward-overlay').classList.remove('hidden');

            setTimeout(() => {
                document.getElementById('reward-overlay').classList.add('hidden');
                flyToTree(npc.id);
            }, 2000);
        } else if (npc.id == 2) {
            // 大祭司(Boss) 掉落藏寶圖
            document.getElementById('reward-item-name').innerText = "亞特蘭提斯藏寶圖";
            document.getElementById('reward-icon-box').innerHTML = `<img src="assets/full-map.jpg" style="border-radius: 15px; border: 4px solid gold; width: 100%; height: 100%; object-fit: cover;">`;
            document.getElementById('reward-overlay').classList.remove('hidden');

            setTimeout(() => {
                document.getElementById('reward-overlay').classList.add('hidden');
                flyToTree(npc.id);
            }, 2500);
        } else {
            flyToTree(npc.id);
        }
    } else {
        // 答題錯誤！
        wrongAttempts++;
        if (!wrongNpcIds.includes(npc.id)) wrongNpcIds.push(npc.id);
        
        hp--; 
        document.getElementById('hp-bar').innerText = "❤️".repeat(hp);
        
        // 關閉對話框，觸發海怪巨幅抖動擊落特寫
        document.getElementById('dialog-overlay').classList.add('hidden');
        showWrongMonsterAnimation(npc);
    }
}

// 錯誤震撼擊落動畫
function showWrongMonsterAnimation(npc) {
    if (hp > 0) {
        playSnd('snd-wrong'); 
    }
    
    const animOverlay = document.getElementById('wrong-animation-overlay');
    const monsterPic = document.getElementById('wrong-monster-pic');
    
    monsterPic.style.backgroundImage = `url('assets/npc${npc.id}.png')`;
    animOverlay.classList.remove('hidden');
    monsterPic.classList.add('wrong-shake-card');
    
    setTimeout(() => {
        animOverlay.classList.add('hidden');
        monsterPic.classList.remove('wrong-shake-card');
        
        if (hp <= 0) {
            triggerPriestsCurse();
        } else {
            closeDialog();
        }
    }, 1800);
}

// 大祭司吞噬詛咒動畫 (Game Over)
function triggerPriestsCurse() {
    isPaused = true;
    keys = {};
    const bgm = document.getElementById('bgm');
    if(bgm) bgm.pause();
    
    playSnd('snd-curse'); 
    
    document.getElementById('curse-overlay').classList.remove('hidden');
}

function flyToTree(npcId) {
    const npcEl = document.getElementById(`npc-${npcId}`);
    const targetEl = document.getElementById('btn-tree');
    if(!npcEl || !targetEl) return;

    const start = npcEl.getBoundingClientRect();
    const end = targetEl.getBoundingClientRect();

    const flying = document.createElement('div');
    flying.className = 'flying-card';
    flying.style.backgroundImage = `url('assets/npc${npcId}.png')`;
    flying.style.left = start.left+'px'; flying.style.top = start.top+'px';
    document.body.appendChild(flying);

    setTimeout(() => {
        flying.style.left = end.left+'px'; flying.style.top = end.top+'px';
        flying.style.transform = 'scale(0.2)'; flying.style.opacity = '0';
    }, 50);

    setTimeout(() => {
        flying.remove();
        updateQuestTree();
        
        const npcObj = npcs.find(n => n.id == npcId);
        if(npcObj) npcObj.active = false; 
        document.getElementById(`npc-${npcId}`).style.display = "none";
        
        if (fragments === 10) {
            // 所有海怪擊敗，自動執行勝利動畫
            setTimeout(startVictoryAnimation, 1000);
        } else {
            isPaused = false; 
            playerPos.x += 100; 
            updateView();
        }
    }, 1250);
}

function updateQuestTree() {
    const chains = [["1","3","8"],["6","9","10"],["5","4","7"],["2"]];
    chains.forEach((chain, bIdx) => {
        const branchDiv = document.getElementById(bIdx===3?'branch-boss' : `branch-${bIdx+1}`);
        if(!branchDiv) return;
        branchDiv.innerHTML = bIdx===3?"<h3 style='color:gold;'>最終霸主</h3>":`<h3>線路 ${bIdx+1}</h3>`;
        chain.forEach(id => {
            const node = document.createElement('div');
            node.className = `tree-node ${defeatedIDs.includes(id)?'active':''}`;
            node.style.backgroundImage = `url('assets/npc${id}.png')`;
            branchDiv.appendChild(node);
        });
    });
}

function updateView() {
    const p = document.getElementById('player');
    p.style.left = playerPos.x+'px'; 
    p.style.top = playerPos.y+'px';
    p.style.transform = `scaleX(${playerDirection})`; 
}

function closeDialog() { 
    isPaused = false; 
    keys = {}; 
    document.getElementById('dialog-overlay').classList.add('hidden'); 
    
    // === 【新增】：如果中途撤退或是答錯，將該海怪需要的道具恢復為未消耗狀態 ===
    if (targetNPC && !defeatedIDs.includes(targetNPC.id.toString())) {
        const need = strategyMap[targetNPC.id].need;
        if (need) {
            if (Array.isArray(need)) {
                inventory.forEach(i => {
                    if (need.includes(i.id)) i.used = false;
                });
            } else {
                const item = inventory.find(i => i.id === need);
                if (item) item.used = false;
            }
        }
    }
    
    if (targetNPC) {
        playerPos.x += (playerPos.x < targetNPC.x) ? -120 : 120;
        playerPos.y += (playerPos.y < targetNPC.y) ? -120 : 120;
    } else {
        playerPos.x += 100;
    }
    
    playerPos.x = Math.max(0, Math.min(window.innerWidth-100, playerPos.x));
    playerPos.y = Math.max(0, Math.min(window.innerHeight-100, playerPos.y));
    
    updateView(); 
}

function toggleInventory() { 
    updateInventoryUI(); 
    const el = document.getElementById('inventory-overlay');
    el.classList.toggle('hidden'); 
    isPaused = !el.classList.contains('hidden');
    if (!isPaused) keys = {};
}
function toggleQuestTree() { 
    updateQuestTree(); 
    const el = document.getElementById('tree-overlay');
    el.classList.toggle('hidden'); 
    isPaused = !el.classList.contains('hidden');
    if (!isPaused) keys = {};
}
function togglePuzzle() { 
    const el = document.getElementById('puzzle-overlay');
    el.classList.toggle('hidden'); 
    isPaused = !el.classList.contains('hidden');
    if (!isPaused) keys = {};
}

function updateInventoryUI() {
    const grid = document.getElementById('inventory-grid'); grid.innerHTML = '';
    inventory.forEach(item => {
        const slot = document.createElement('div');
        slot.className = `item-slot ${item.used?'used':''}`;
        slot.innerHTML = `<img src="assets/${item.id}.png" style="width:70%"><div style="font-size:12px; font-weight:bold; margin-top:5px;">${item.name}</div>`;
        if(!item.used) slot.onclick = () => selectItem(item.id);
        grid.appendChild(slot);
    });
}

function selectItem(id) {
    const item = inventory.find(i=>i.id===id);
    if (!targetNPC) return;
    
    if (targetNPC.id == 2) {
        alert("對抗大祭司不需要手動選擇道具，只要集齊三神器，直接碰撞祭司就會自動發動！");
        return;
    }

    const need = strategyMap[targetNPC.id].need;
    if(need === id) {
        item.used = true;
        document.getElementById('inventory-overlay').classList.add('hidden');
        showQuiz(targetNPC);
    } else { alert("道具無效！"); }
}

// === 全新改版的勝利動畫 (藏寶圖尋寶 + 後台紀錄) ===
function startVictoryAnimation() {
    isPaused = true; playSnd('snd-victory'); 
    const bgm = document.getElementById('bgm');
    if(bgm) bgm.pause();
    
    document.getElementById('map-locked-hint').style.display = 'none';
    document.getElementById('map-area').style.borderColor = 'gold';
    document.getElementById('map-area').style.boxShadow = '0 0 50px gold';
    
    document.getElementById('puzzle-overlay').classList.remove('hidden');
    
    // 計算遊戲耗時與答對率
    const totalSeconds = Math.floor((Date.now() - startTime) / 1000);
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    const timeStr = `${m} 分 ${s} 秒`;

    const totalAttempts = 10 + wrongAttempts;
    const accuracyValue = Math.round((10 / totalAttempts) * 100) + "%";
    const wrongNpcIdsStr = wrongNpcIds.length > 0 ? wrongNpcIds.join(", ") : "無";
    const correctNpcIdsStr = correctNpcIds.length > 0 ? correctNpcIds.join(", ") : "無";

    // 傳送資料到後台 API_URL
    try {
        fetch(API_URL, {
            method: 'POST',
            mode: 'no-cors', 
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                action: "saveRecord",
                playerName: playerName,
                time: timeStr,
                hp: hp,
                accuracy: accuracyValue,
                wrongQuestions: wrongNpcIdsStr,
                correctQuestions: correctNpcIdsStr
            })
        });
    } catch(err) {
        console.error("後台資料傳送失敗: ", err);
    }

    // 動畫繪製航線
    setTimeout(() => {
        document.getElementById('route-svg').style.display = 'block';
        const path = document.getElementById('route-path');
        path.style.animation = "drawPath 3.5s forwards linear";
        
        // 當路徑畫到終點時，顯示紅色 X 標記！
        setTimeout(() => {
            const xMark = document.getElementById('x-mark');
            if(xMark) xMark.style.display = 'block';
        }, 3500);
        
        // 路徑動畫與 X 標記都顯示完畢後，彈出史詩級結局畫面
        setTimeout(() => {
            document.getElementById('end-title').innerText = "傳奇船長誕生！";
            document.getElementById('end-subtitle').innerHTML = `${playerName} 已成功找到亞特蘭提斯寶藏！<br><br>
            <span style="font-size: 24px; color: #ffb703;">🏆 冒險戰報 ➔ 耗時: ${timeStr} | 剩餘生命: ${hp} ❤️</span><br>
            <span style="font-size: 20px; color: #ccc;">🎯 答對率: ${accuracyValue} | ❌ 錯題題號: ${wrongNpcIdsStr}</span>`;
            document.getElementById('end-screen').classList.remove('hidden');
        }, 5000);
        
    }, 1000);
}

// 初始化載入
initData();