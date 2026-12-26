const PROJECT_ROOT = require('node:path').resolve(__dirname, '..');
// Реальные клики пожертвования и переходов prestige в одном изолированном Chromium.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({headless:true});
    try {
        const page = await browser.newPage({viewport:{width:1500,height:1100}});
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        // При настоящих reload сохраняем localStorage; только останавливаем
        // новые таймеры после инициализации, чтобы проверять точные границы.
        await page.addInitScript(() => {
            window.addEventListener('load', () => {
                if (typeof game !== 'undefined') game.stop();
            });
        });
        await page.goto(pathToFileURL(path.join(PROJECT_ROOT,'index.html')).href);
        await page.evaluate(() => {
            game.stop();
            document.querySelectorAll('.modal-overlay.active').forEach(el => el.classList.remove('active'));
            game.reset(); game.stop(); game.selectSpiritualRoot('common');
            game.realmIndex=3; game.subLevel=1; game.years=100; game.birthYear=16;
            game.sect={id:'moon_lake',rank:0,contribution:0};
            game.pills=100; game.stones=0; game.daoEssence=0; game.flags={};
            Math.random=()=>.5;
            const excludes=SECTS.find(s=>s.id==='moon_lake').missions.filter(id=>id!=='donate_pills_sect');
            game.sectMissions=[
                game._generateOneMission(excludes),
                {templateId:'prove_spirit',text:'Проверка духа',description:'Дух 1+',check:{spirit:1},reward:{stones:100},cooldown:0}
            ];
            window.donationCalls=[];
            const original=game.donatePills;
            game.donatePills=function(amount){donationCalls.push(amount);return original.call(this,amount);};
            switchTab('sect'); updateUI();
        });
        async function click(button) {
            await button.click();
            // Рендер продукта откладывается до окончания исходного click.
            await page.evaluate(() => new Promise(resolve => setTimeout(resolve,0)));
        }
        const donationPanel = page.locator('.sect-donations');
        const resource = donationPanel.locator('select');
        const amount = donationPanel.locator('input');
        const submit = donationPanel.locator('.sect-donate-submit');
        const preview = donationPanel.locator('#sect-donation-preview');
        const target = donationPanel.locator('.sect-donate-target');
        const mission = page.locator('.sect-mission-card[data-index="0"]');
        const missionAction = mission.locator('.sect-mission-action button');

        assert.equal(await missionAction.innerText(),'Пожертвовать 6');
        assert.match(await missionAction.getAttribute('title'),/Сдать 6 пилюль и сразу получить награду за поручение/);
        assert.equal(await page.locator('button[onclick="completeSectMissionUI(0)"]').count(),0);
        assert.equal(await resource.inputValue(),'pills');
        await amount.fill('5');
        await click(submit);
        assert.deepEqual(await page.evaluate(() => ({
            pills:game.pills,contribution:game.sect.contribution,stones:game.stones,cooldown:game.sectMissions[0].cooldown
        })),{pills:95,contribution:25,stones:0,cooldown:0});
        assert.match(await mission.locator('.sect-mission-desc').textContent(),/Пожертвовано пилюль 5 \/ 6/);
        assert.equal(await missionAction.innerText(),'Пожертвовать 1');
        await amount.fill('1');
        assert.match(await preview.textContent(), /Вклад \+48.*\+19 камней/);
        await click(submit);
        const donation = await page.evaluate(() => ({
            pills:game.pills,contribution:game.sect.contribution,stones:game.stones,
            cooldown:game.sectMissions[0].cooldown,completed:game.flags.sectMissionsCompleted
        }));
        assert.deepEqual(donation,{pills:94,contribution:73,stones:19,cooldown:20,completed:1});
        assert.deepEqual(await page.evaluate(() => donationCalls),[5,1]);
        assert.match(await mission.textContent(),/Через 20 лет/);
        assert.equal(await page.locator('button[onclick="completeSectMissionUI(1)"]').isEnabled(),true);
        assert.equal(await page.evaluate(() => game.canCompleteSectMission(1)),true);
        console.log('PASS Одиночные клики сдачи 5 и 1 сохраняют обе награды и закрывают только квест пожертвования');

        await page.evaluate(() => saveGame());
        await page.reload();
        assert.deepEqual(await page.evaluate(() => {
            game.stop(); switchTab('sect');
            return {pills:game.pills,contribution:game.sect.contribution,stones:game.stones,
                cooldown:game.sectMissions[0].cooldown,completed:game.flags.sectMissionsCompleted};
        }),donation);
        assert.equal(await page.evaluate(() => game.completeSectMission(0)),false);
        await click(submit);
        assert.deepEqual(await page.evaluate(() => ({
            pills:game.pills,contribution:game.sect.contribution,stones:game.stones,
            cooldown:game.sectMissions[0].cooldown,completed:game.flags.sectMissionsCompleted
        })),{pills:93,contribution:78,stones:19,cooldown:20,completed:1});
        assert.equal(await page.evaluate(() => game.sectMissions[1].templateId),'prove_spirit');
        await click(page.locator('button[onclick="completeSectMissionUI(1)"]'));
        assert.equal(await page.evaluate(() => game.stones),119);
        assert.equal(await page.evaluate(() => game.flags.sectMissionsCompleted),2);
        console.log('PASS Reload не дублирует автоматическую выплату; обычное готовое задание требует своего клика');

        await page.reload();
        await page.evaluate(() => {
            game.stop();game._paused=true;game.stones=200;game.pills=100;game.daoEssence=20;game.artifactDust=20;
            game.sect.contribution=148;game.sectMissions=[];switchTab('sect');updateUI();
        });
        await resource.selectOption('stones');
        assert.equal(await amount.inputValue(),'100');
        await amount.fill('25');
        await page.evaluate(() => {updateUI();renderSects();});
        assert.equal(await amount.evaluate(el=>document.activeElement===el),true);
        assert.equal(await amount.inputValue(),'25');
        assert.match(await preview.textContent(),/До ранга хватит 20/);
        await click(target);
        assert.equal(await amount.inputValue(),'20');
        assert.equal(await page.evaluate(()=>game.stones),200);
        await page.evaluate(() => { game.sect.contribution++;updateUI(); });
        assert.equal(await amount.inputValue(),'10');
        await click(submit);
        assert.deepEqual(await page.evaluate(()=>[game.stones,game.sect.contribution,game.sect.rank,game._paused]),[190,150,1,true]);
        assert.equal(await amount.inputValue(),'');
        assert.equal(await submit.isEnabled(),false);
        assert.equal(await target.isEnabled(),false);
        assert.match(await preview.textContent(),/Для повышения нужна ступень/);
        await resource.selectOption('essence');
        assert.equal(await amount.inputValue(),'10');
        await amount.fill('21');
        assert.match(await preview.textContent(),/2 × 25%/);
        assert.equal(await submit.isEnabled(),false);
        await amount.fill('9');
        assert.match(await preview.textContent(),/без свитка/);
        await amount.fill('10.5');
        assert.equal(await submit.isEnabled(),false);
        await resource.selectOption('stones');
        await page.evaluate(()=>{game.realmIndex=7;game.sect.contribution=12000;game._syncSectRank(false);updateUI();});
        assert.equal(await resource.locator('[value="stones"]').count(),0);
        assert.equal(await submit.isEnabled(),false);
        assert.equal(await target.isVisible(),false);
        await resource.selectOption('dust');
        assert.match(await preview.textContent(),/1 × 10%/);
        await amount.fill('19');
        assert.equal(await submit.isEnabled(),false);
        await amount.fill('10');
        await click(submit);
        assert.equal(await page.evaluate(()=>game.artifactDust),10);
        for(const width of [320,390,1150,1280]){
            await page.setViewportSize({width,height:900});
            await page.evaluate(()=>{renderSects();updateUI();});
            assert.ok(await donationPanel.evaluate(el=>el.scrollWidth<=el.clientWidth
                && el.getBoundingClientRect().right<=innerWidth && el.getBoundingClientRect().left>=0));
        }
        await page.setViewportSize({width:1500,height:1100});
        await page.evaluate(()=>{game._paused=false;});
        console.log('PASS Сумма до ранга, ручной ввод, пауза, предел вклада и четыре ширины экрана');

        for (const [realm,rank,initial,payment,paid,earned,total,result] of [
            [3,0,120,6,'Вклад +30','+53 вклада · +19 камней','Вклад +83, +19 камней',[203,19,94,1]],
            [7,3,11990,12,'Вклад +192, +48 камней','+87 камней · +1 пилюля','Вклад +192, +135 камней, +1 пилюля',[12182,135,89,4]]
        ]) {
            await page.evaluate(({realm,rank,initial})=>{
                game.stop();game._paused=true;game.realmIndex=realm;game.subLevel=1;game.stones=0;game.pills=100;
                game.years++;game.sect={id:'moon_lake',rank,contribution:initial};
                game.daoLevel=game.getDaoLevelCap();game.daoProgress=game.daoNeeded()-2;
                const excludes=SECTS.find(s=>s.id==='moon_lake').missions.filter(id=>id!=='donate_pills_sect');
                game.sectMissions=[game._generateOneMission(excludes),
                    {templateId:'prove_spirit',check:{spirit:1},reward:{stones:1},cooldown:0}];
                switchTab('sect');updateUI();
            },{realm,rank,initial});
            await amount.fill(String(payment));
            const reward = mission.locator('.sect-mission-reward');
            assert.equal(await missionAction.innerText(),'Пожертвовать '+payment);
            assert.equal(await reward.innerText(),'За сдачу · '+paid+'\nЗа поручение · '+earned+' · +опыт Дао');
            assert.match(await preview.textContent(),/опыт Дао/);
            await page.evaluate(()=>{game.addDaoProgress(1);updateTickUI();});
            assert.equal(await reward.innerText(),'За сдачу · '+paid+'\nЗа поручение · '+earned);
            assert.equal(await page.locator('.sect-mission-reward .v2-resource-dao').count(),0);
            const text=await preview.textContent();
            assert.doesNotMatch(text,/опыт Дао/);
            const summary='−'+payment+' пилюль → '+total;
            assert.equal(text.split('\n')[0],summary);
            assert.ok((await missionAction.getAttribute('title')).endsWith(summary));
            await click(missionAction);
            assert.deepEqual(await page.evaluate(()=>[game.sect.contribution,game.stones,game.pills,game.sect.rank]),result);
            assert.equal(await page.evaluate(()=>game.getDaoProgressRoom()),0);
            assert.equal(await page.evaluate(()=>game.donatePillsForMission(0)),false);
        }
        await page.evaluate(()=>{game._paused=false;});
        console.log('PASS Обе подсказки учитывают повышение до Внутреннего и Главы, полную шкалу Дао и фактическую выдачу');

        await page.evaluate(() => {
            game.stop();
            document.querySelectorAll('.modal-overlay.active').forEach(el => el.classList.remove('active'));
            game.reset(); game.stop(); game.selectSpiritualRoot('common');
            game.realmIndex=10; game.subLevel=4; game.years=150000; game.birthYear=149000;
            game.prestige.totalRebirths=2; game.prestige.qualifiedRebirths=2;game.prestige.karma=149; game.prestige.karmaSpent=0;
            game.prestige.karmaUpgrades={}; game.prestige.bodyAscensions={};
            game.prestige.permanentMilestones=[]; game.prestige.lastBody='peasant';
            // Не beginRebirth: этот сценарий проверяет прежние 149, без новой кармы жизни.
            game.pendingRebirth={karmaEarned:0,naturalDeath:false,bodyId:'peasant'};
            selectedRebirthBody='peasant';
            document.getElementById('rebirth-modal').classList.add('active');
            renderRebirthContent(); updateUI();
        });
        const wealth = page.locator('button[onclick="buyKarmaUpgradeUI(\'wealth\')"]');
        assert.match(await wealth.textContent(),/Купить \(4 кармы\)/);
        assert.equal(await page.evaluate(() => game.meetsRealmRequirement(11)),false);
        await click(wealth);
        const ledger = await page.evaluate(() => ({
            karma:game.prestige.karma,spent:game.prestige.karmaSpent,
            total:game.prestige.karma+game._getTotalKarmaSpent(),wealth:game.prestige.karmaUpgrades.wealth,
            gate11:game.meetsRealmRequirement(11),rebirths:game.prestige.totalRebirths,pendingEarned:game.pendingRebirth.karmaEarned
        }));
        assert.deepEqual(ledger,{karma:145,spent:4,total:149,wealth:1,gate11:false,rebirths:2,pendingEarned:0});
        await page.reload();
        assert.equal(await page.locator('#rebirth-modal').evaluate(el=>el.classList.contains('active')),true);
        assert.deepEqual(await page.evaluate(() => ({
            karma:game.prestige.karma,spent:game.prestige.karmaSpent,
            total:game.prestige.karma+game._getTotalKarmaSpent(),wealth:game.prestige.karmaUpgrades.wealth,
            gate11:game.meetsRealmRequirement(11),rebirths:game.prestige.totalRebirths,pendingEarned:game.pendingRebirth.karmaEarned
        })),ledger);
        console.log('PASS Покупка со скидкой тратит ровно 4 кармы; накопленные 149 не открывают барьер 150 после reload');

        assert.equal(await page.evaluate(() => game.isBodyUnlocked('ancient_reincarnation')),false);
        await page.evaluate(() => selectBody('ancient_reincarnation'));
        assert.deepEqual(await page.evaluate(() => ({
            selected:selectedRebirthBody,pending:game.pendingRebirth.bodyId
        })),{selected:'peasant',pending:'peasant'});
        await page.evaluate(() => {
            game.pendingRebirth.bodyId='ancient_reincarnation';
            selectedRebirthBody='ancient_reincarnation';
            saveGame();
        });
        await page.reload();
        const beforeClosed = await page.evaluate(() => ({
            rebirths:game.prestige.totalRebirths,realm:game.realmIndex,sub:game.subLevel,
            karma:game.prestige.karma,spent:game.prestige.karmaSpent,body:game.prestige.lastBody,
            pending:game.pendingRebirth.bodyId,root:game.spiritualRoot.id
        }));
        await click(page.locator('#rebirth-modal button[onclick="performRebirth()"]'));
        assert.deepEqual(await page.evaluate(() => ({
            rebirths:game.prestige.totalRebirths,realm:game.realmIndex,sub:game.subLevel,
            karma:game.prestige.karma,spent:game.prestige.karmaSpent,body:game.prestige.lastBody,
            pending:game.pendingRebirth.bodyId,root:game.spiritualRoot.id
        })),beforeClosed);
        assert.equal(await page.locator('#rebirth-modal').evaluate(el=>el.classList.contains('active')),true);
        assert.equal(await page.locator('#root-modal').evaluate(el=>el.classList.contains('active')),false);
        console.log('PASS Закрытое тело нельзя выбрать или применить из подменённого сохранённого pending; модалка остаётся');

        await page.evaluate(() => {
            game.stop();
            document.querySelectorAll('.modal-overlay.active').forEach(el => el.classList.remove('active'));
            game.reset(); game.stop();
            game.prestige.totalRebirths=10; game.prestige.lastBody='ancient_reincarnation';
            game.prestige.bodyAscensions={ancient_reincarnation:1};
            game.prestige.permanentMilestones=[]; game._minRootTier=null;
            game.spiritualRoot=null; game.pendingRebirth=null; game.spirit=10; game.strength=10;
            showSpiritualRootModal();
        });
        assert.equal(await page.evaluate(() => game.getMinRootTier()),'epic');
        assert.deepEqual(await page.evaluate(() => game.getAvailableRoots().map(root=>root.id)),['spirit_body']);
        assert.equal(await page.locator('.root-card[onclick="selectRootUI(\'common\')"]').count(),0);
        await page.evaluate(() => {selectRootUI('common');acceptRoot('common');});
        assert.deepEqual(await page.evaluate(() => ({
            root:game.spiritualRoot,spirit:game.spirit,strength:game.strength
        })),{root:null,spirit:10,strength:10});
        assert.equal(await page.locator('#root-modal').evaluate(el=>el.classList.contains('active')),true);
        await click(page.locator('.root-card[onclick="selectRootUI(\'spirit_body\')"]'));
        assert.equal(await page.locator('#btn-accept-root').isVisible(),true);
        await click(page.locator('#btn-accept-root'));
        const accepted = await page.evaluate(() => {
            game.stop();
            return {root:game.spiritualRoot.id,spirit:game.spirit,strength:game.strength};
        });
        assert.deepEqual(accepted,{root:'spirit_body',spirit:13,strength:11});
        await page.evaluate(() => {acceptRoot('spirit_body');acceptRoot('common');showSpiritualRootModal();});
        assert.deepEqual(await page.evaluate(() => ({
            root:game.spiritualRoot.id,spirit:game.spirit,strength:game.strength
        })),accepted);
        assert.equal(await page.locator('#root-modal').evaluate(el=>el.classList.contains('active')),false);
        console.log('PASS Минимум epic скрывает и отвергает common; принятие Духовного Тела даёт статы один раз');

        assert.deepEqual(errors,[]);
        console.log('7 браузерных сценариев прошли, 0 ошибок страницы');
    } finally {
        await browser.close();
    }
})().catch(error=>{console.error(error);process.exitCode=1;});
