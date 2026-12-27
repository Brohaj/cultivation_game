const PROJECT_ROOT = require('node:path').resolve(__dirname, '..');
// Реальное превью и клики содержательных развилок, без пользовательского профиля.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({headless:true});
    try {
        const page = await browser.newPage({viewport:{width:1500,height:1100}});
        const errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        const save=JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT,'test-fixtures','player-report-v14.json'),'utf8'));
        await page.addInitScript(data=>localStorage.setItem('cultivation_game_prototype_save',JSON.stringify(data)),save);
        await page.goto(pathToFileURL(path.join(PROJECT_ROOT,'index.html')).href);
        await page.evaluate(()=>game.stop());
        await page.evaluate(()=>{
            window.setDecisionScenario=(id,step,flags={})=>{
                game.gameOver=false;game.pendingRebirth=null;game.realmIndex=7;
                game.strength=100;game.spirit=100;game.luck=30;game.stones=5000;
                game.daoEssence=1000;game.artifactDust=1000;game.flags={};game.sect=null;
                game.artifacts=[];game.equippedArtifacts={weapon:null,armor:null,accessory:null,treasure:null};
                game.lastAdventureReward=null;game.completedAdventures=[];game.adventureRumors=[];
                game.activeAdventures=[{id,currentStep:step,flags,awaitingChoice:true,completedSteps:[],stepStartYear:game.years,stepDuration:0}];
                Math.random=()=>0;switchTab('adventures');updateUI();
            };
        });
        async function clickChoice(button) {
            await button.click();
            // Продукт откладывает замену нажатого DOM до завершения click.
            await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,0)));
        }

        await page.evaluate(()=>{setDecisionScenario('demon_lair',1,{stealth:true});game.spirit=132;renderAdventures();});
        const altar = page.locator('.adventure-choice-btn').nth(1);
        assert.doesNotMatch(await altar.innerText(), /скверн/i);
        await page.evaluate(()=>{game.prestige.soulTainted=true;renderAdventures();});
        assert.match(await altar.innerText(), /Скверна на душе останется/);
        await page.evaluate(()=>{game.prestige.soulTainted=false;renderAdventures();});
        let button=page.locator('.adventure-choice-btn').first();
        assert.match(await button.locator('.adventure-choice-reqs').textContent(),/Дух: нужно 133 · у вас 132/);
        assert.equal(await button.locator('.adventure-choice-reqs .adventure-check-fail').count(),1);
        await clickChoice(button);
        assert.equal(await page.evaluate(()=>game.activeAdventures[0].flags.purified_partial),true);
        assert.equal(await page.evaluate(()=>game.spirit),129);
        console.log('PASS Позднее превью показывает фиксированный порог 133 и исполняет красную провальную ветку');

        await page.evaluate(()=>{setDecisionScenario('demon_lair',1,{stealth:true});game.spirit=133;renderAdventures();});
        button=page.locator('.adventure-choice-btn').first();
        assert.match(await button.locator('.adventure-choice-reqs').textContent(),/Дух: нужно 133 · у вас 133/);
        assert.equal(await button.locator('.adventure-choice-reqs .adventure-check-pass').count(),1);
        await clickChoice(button);
        assert.equal(await page.evaluate(()=>game.activeAdventures[0].flags.purified),true);
        assert.equal(await page.evaluate(()=>game.spirit),133);
        console.log('PASS Точная граница поздней проверки совпадает у UI и обработчика');

        await page.evaluate(()=>{setDecisionScenario('root_eater',1,{flooded:true});game.realmIndex=2;game.strength=6;renderAdventures();});
        button=page.locator('.adventure-choice-btn').first();
        assert.match(await button.locator('.adventure-choice-reqs').textContent(),/Сила: нужно 6 · у вас 6/);
        assert.match(await button.locator('.adventure-choice-desc').textContent(),/Ослабленная/);
        await clickChoice(button);
        assert.equal(await page.evaluate(()=>game.daoEssence),1005);
        assert.equal(await page.evaluate(()=>game.artifacts.length),1);
        console.log('PASS Затопление облегчает проверку в реальном интерфейсе и сохраняет ядро');

        await page.evaluate(()=>{setDecisionScenario('root_eater',1,{lured:true});game.realmIndex=2;game.luck=4;renderAdventures();});
        button=page.locator('.adventure-choice-btn').nth(1);
        assert.match(await button.locator('.adventure-choice-reqs').textContent(),/Удача: нужно 4 · у вас 4/);
        await clickChoice(button);
        assert.equal(await page.evaluate(()=>game.stones),5035);
        console.log('PASS Ловушка показывает и применяет отдельный порог захвата');

        await page.evaluate(()=>setDecisionScenario('ancient_tomb',3,{luck_pass:true,guardian_escaped:true}));
        const scraps=page.locator('.adventure-choice-btn').nth(2);
        assert.match(await scraps.innerText(), /только эссенция и пыль/);
        assert.doesNotMatch(await scraps.innerText(), /эпического|сам разрешил/);
        await page.evaluate(()=>setDecisionScenario('ancient_tomb',3,{luck_pass:true,guardian_defeated:true}));
        button=page.locator('.adventure-choice-btn').nth(2);
        assert.match(await button.locator('.adventure-choice-desc').textContent(),/не ниже эпического/);
        await clickChoice(button);
        assert.equal(await page.evaluate(()=>game.artifacts[0].tier),'epic');
        console.log('PASS Итог Зала обещает и выдаёт эпический артефакт при целой печати');

        await page.evaluate(()=>setDecisionScenario('ascend_heavenly_auction',0,{}));
        button=page.locator('.adventure-choice-btn').nth(1);
        assert.match(await button.locator('.adventure-choice-reqs').textContent(),/200 камней/);
        assert.match(await button.locator('.adventure-choice-desc').textContent(),/не ниже редкого/);
        await clickChoice(button);
        assert.equal(await page.evaluate(()=>game.stones),4800);
        assert.equal(await page.evaluate(()=>game.activeAdventures[0].flags.bought),true);
        button=page.locator('.adventure-choice-btn').first();
        assert.match(await button.locator('.adventure-choice-desc').textContent(),/Купленный артефакт не ниже редкого/);
        assert.match(await button.locator('.adventure-choice-duration').textContent(),/20 лет/);
        await clickChoice(button);
        assert.equal(await page.evaluate(()=>game.activeAdventures[0].stepDuration),20);
        assert.equal(await page.evaluate(()=>game.artifacts.length),0);
        await page.evaluate(()=>{game.years+=game.activeAdventures[0].stepDuration;game.tickAdventures();});
        assert.equal(await page.evaluate(()=>game.artifacts[0].tier),'rare');
        console.log('PASS Платная покупка Чёрного Рынка показывает цену и отдельный результат');

        await page.evaluate(()=>setDecisionScenario('ascend_spirit_forest',1,{invited:true}));
        button=page.locator('.adventure-choice-btn').nth(1);
        assert.match(await button.locator('.adventure-choice-desc').textContent(),/\+30% кармы/);
        assert.doesNotMatch(await button.innerText(), /двух семян|второе семя|не складываются/i);
        await clickChoice(button);
        await page.evaluate(()=>{game.years+=game.activeAdventures[0].stepDuration;game.tickAdventures();});
        assert.equal(await page.evaluate(()=>game.flags.ancient_tree_seed),true);
        for (const [id, other, index] of [['forgotten_garden','ancient_tree_seed',2],['ascend_spirit_forest','dao_tree_seed',1]]) {
            await page.evaluate(id=>{setDecisionScenario(id,1,{});game.spirit=300;renderAdventures();},id);
            const seed=page.locator('.adventure-choice-btn').nth(index);
            assert.match(await seed.innerText(), /\+30% кармы/);
            assert.doesNotMatch(await seed.innerText(), /двух семян|второе семя|не складываются/i);
            await page.evaluate(other=>{game.flags[other]=true;renderAdventures();},other);
            assert.match(await seed.innerText(), /Бонусы двух семян не складываются/);
        }
        await page.evaluate(()=>setDecisionScenario('forgotten_garden',0));
        assert.doesNotMatch(await page.locator('.adventure-choice-btn').last().innerText(), /семя/i);
        await page.evaluate(()=>{setDecisionScenario('forgotten_garden',1);game.spirit=1;renderAdventures();});
        const refused=page.locator('.adventure-choice-btn').nth(2);
        assert.match(await refused.innerText(), /только пыль/);
        assert.doesNotMatch(await refused.innerText(), /\+30%|не складываются/);
        await clickChoice(refused);
        assert.equal(await page.evaluate(()=>!!game.flags.dao_tree_seed),false);
        for (const [forest, garden, label] of [[false,false,''], [true,false,'Семя Жизни'], [false,true,'Семя Древа Дао'], [true,true,'Оба семени']]) {
            const rows = await page.evaluate(([forest,garden]) => {
                game.flags.ancient_tree_seed=forest;
                game.flags.dao_tree_seed=garden;
                return heroTipRows('tip-rebirth').filter(row=>/семя|семени/i.test(row.label));
            },[forest,garden]);
            assert.deepEqual(rows.map(row=>row.label),label ? [label] : []);
            if (label) assert.match(rows[0].value,/\+30%/);
        }
        await page.evaluate(()=>setDecisionScenario('oblivion_gate',1));
        assert.doesNotMatch(await page.locator('.adventure-choice-btn').nth(1).innerText(), /золотую таблицу/i);
        console.log('PASS Варианты учитывают обе очередности семян и показывают только знакомые находки');

        assert.deepEqual(errors,[]);
        console.log('Проверки развилок прошли без ошибок страницы');
    } finally {
        await browser.close();
    }
})().catch(error=>{console.error(error);process.exitCode=1;});
