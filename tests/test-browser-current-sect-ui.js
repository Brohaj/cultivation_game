const PROJECT_ROOT = require('node:path').resolve(__dirname, '..');
// Единый актуальный index: секты и ученики 0.7 в новом интерфейсе.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const makeSyntheticSectPlayer=require('./test-synthetic-player');

(async()=>{
    const browser=await chromium.launch({headless:true});
    try {
        const fixture=makeSyntheticSectPlayer();
        const page=await browser.newPage({viewport:{width:1280,height:900}});
        const errors=[];page.on('pageerror',error=>errors.push(error.message));
        await page.addInitScript(save=>{
            if(localStorage.getItem('cultivation_game_prototype_save')===null)
                localStorage.setItem('cultivation_game_prototype_save',JSON.stringify(save));
            window.addEventListener('load',()=>{if(typeof game!=='undefined')game.stop();});
        },fixture);
        await page.goto(pathToFileURL(path.join(PROJECT_ROOT,'index.html')).href+'?demo=disciples');
        await page.locator('.tab-btn[data-tab="sect"]').click();
        const view=()=>page.evaluate(()=>game.getDiscipleView());
        const candidateCard=id=>page.locator(`.disciple-candidate[data-candidate-id="${id}"]`);
        const discipleCard=id=>page.locator(`.disciple-card[data-disciple-id="${id}"]`);
        async function clickAcrossRefresh(locator){
            await locator.scrollIntoViewIfNeeded();await locator.evaluate(el=>window.pressedSectControl=el);
            const box=await locator.boundingBox();assert.ok(box);
            await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();
            await page.evaluate(()=>{renderSects();updateUI();});
            assert.equal(await page.evaluate(()=>pressedSectControl.isConnected),true,'Тики не заменяют нажатую кнопку');
            await page.mouse.up();await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,0)));
        }
        async function hireAvailable(){
            const initial=await view(),candidate=initial.candidates.find(c=>c.canHire);assert.ok(candidate);
            const before=await page.evaluate(()=>game.stones);
            await clickAcrossRefresh(candidateCard(candidate.id).locator('button'));
            assert.equal((await view()).disciples.length,initial.disciples.length+1);
            assert.equal(await page.evaluate(()=>game.stones),before-candidate.cost);
            return candidate;
        }
        let passed=0;
        async function check(name,fn){await fn();passed++;console.log(`PASS ${name}`);}

        await check('Синтетический сейв v16 открывает 4 места и кандидатов в едином новом интерфейсе',async()=>{
            assert.equal(await page.locator('body').evaluate(el=>el.classList.contains('ui-v2')),true);
            assert.equal(await page.evaluate(()=>game.getSectRankIndex()),2);
            assert.equal((await view()).capacity,4);assert.equal((await view()).unlocked,true);
            assert.match(await page.locator('.sect-rank-name').innerText(),/Ядровой/);
            assert.deepEqual(await page.locator('#disciples-section h4').allTextContents(),['Ваши ученики','Ищут наставника']);
            assert.equal(await page.locator('.disciple-candidate').count(),2);
            assert.equal(await page.locator('.sect-active-header .sect-scenery').count(),1);
            assert.equal(await page.locator('.sect-donations').count(),1);
            assert.equal(await page.evaluate(()=>SAVE_KEY),'cultivation_game_prototype_save');
        });
        await check('Пустое поручение не прячет учеников и безопасно показывает ожидание',async()=>{
            await page.evaluate(()=>{game.sectMissions=[null,{cooldown:0},{cooldown:10}];renderSects();});
            assert.equal(await page.locator('.sect-mission-card').count(),3);
            assert.equal(await page.locator('.sect-mission-card button:disabled').count(),3);
            assert.equal(await page.locator('.disciple-candidate').count(),2);
            assert.match(await page.locator('.sect-mission-section').innerText(),/подбирают новое поручение/);
        });
        await check('Найм и дробный XP сохраняют DOM ученика после полной перерисовки и reload',async()=>{
            await page.evaluate(()=>{game.stones=10000;renderSects();});await hireAvailable();
            const id=(await view()).disciples[0].id;
            const result=await page.evaluate(id=>{
                const section=document.getElementById('disciples-section'),card=section.querySelector(`[data-disciple-id="${id}"]`),fill=card.querySelector('.disciple-xp-fill');
                for(let i=0;i<12;i++)game.tick();renderSects();updateUI();
                const d=game.disciplesState.roster.find(d=>d.id===id);
                return {xp:d.xp,budget:d.learningXpThisYear,level:d.level,persistent:section===document.getElementById('disciples-section')
                    &&card===section.querySelector(`[data-disciple-id="${id}"]`)&&fill===card.querySelector('.disciple-xp-fill'),
                    width:parseFloat(fill.style.width),transition:getComputedStyle(fill).transitionDuration};
            },id);
            assert.equal(result.xp,2.88);assert.equal(result.budget,2.88);assert.equal(result.level,1);
            assert.equal(result.persistent,true);assert.ok(result.width>0);assert.equal(result.transition,'0.18s');
            const before=await view();await page.evaluate(()=>saveGame());await page.reload();
            await page.locator('.tab-btn[data-tab="sect"]').click();assert.deepEqual(await view(),before);
        });
        await check('Шесть настоящих учеников не переполняют 1280/1100px и телефон; пожертвования остаются справа на ПК',async()=>{
            await page.evaluate(()=>{
                game.reset();game.stop();game.selectSpiritualRoot('common');game.realmIndex=7;game.years=100;game.birthYear=100;
                game.strength=game.spirit=100;game.stones=10000;game.prestige.karmaUpgrades.mentorEye=1;Math.random=()=>0;
                game.joinSect('jade_purity');game.sect.contribution=getSectRanks(game.sect.id)[3].contribution;game._syncSectRank(false);
                game.sectMissions=[{cooldown:10000},{cooldown:10000},{cooldown:10000}];switchTab('sect');updateUI();
            });
            let iterations=0;
            while((await view()).disciples.length<6){
                assert.ok(++iterations<=12);
                if(!(await view()).candidates.some(c=>c.canHire))await page.evaluate(()=>{
                    game.years=Math.max(game.years+1,game.getDiscipleView().nextRefreshYear);game.tickDisciples();renderSects();
                });
                await hireAvailable();
            }
            for(const width of [1280,1100,390]){
                await page.setViewportSize({width,height:900});await page.evaluate(()=>{renderSects();updateUI();});
                const sizes=await page.evaluate(()=>({viewport:innerWidth,page:document.documentElement.scrollWidth,
                    cards:[...document.querySelectorAll('.disciple-card')].map(el=>({width:el.clientWidth,content:el.scrollWidth})),
                    main:document.querySelector('.v2-sect-main').getBoundingClientRect().x,
                    donation:document.querySelector('.sect-donations').getBoundingClientRect().x}));
                assert.equal(sizes.cards.length,6);assert.ok(sizes.page<=sizes.viewport);
                for(const card of sizes.cards)assert.ok(card.content<=card.width);
                if(width===1280)assert.ok(sizes.donation>sizes.main);
                assert.equal(await page.locator('#disciples-section select,#disciples-section [data-mode],#disciples-section [draggable="true"]').count(),0);
            }
            // Дополнительная высота только для снимка: размеры игрового экрана проверены выше.
            if (process.argv.includes('--screenshots')) {
                await page.setViewportSize({width:1280,height:1200});
                await page.locator('#disciples-section').scrollIntoViewIfNeeded();
                await page.locator('#disciples-section').screenshot({path:path.join(PROJECT_ROOT,'docs','screenshots','current-sect-six-disciples.png')});
            }
            await page.setViewportSize({width:1280,height:900});
        });
        await check('Письмо ученика остаётся в хронике, подтверждение ухода переживает перерисовку',async()=>{
            await page.evaluate(()=>{
                game.milestones.push('ten_breakthroughs'); // Озеро может принять героя после ухода.
                game.daoEssence=25;
                game.sectMissions[0]={templateId:'prove_spirit',check:{spirit:1},reward:{stones:7},cooldown:0};
                game.years++;game.tickDisciples();renderSects();
            });
            assert.equal(await page.locator('#event-log .log-event').filter({hasText:'Письмо от '}).count(),1);
            assert.equal(await page.evaluate(()=>game.daoEssence),25);
            assert.equal(await page.locator('.disciple-training-offer').count(),0);
            await clickAcrossRefresh(page.locator('#btn-leave-sect'));
            assert.match(await page.locator('#leave-sect-confirm').innerText(),/теряете учеников/i);
            await page.evaluate(()=>{renderSects();updateUI();});assert.equal(await page.locator('#leave-sect-confirm').isVisible(),true);
            await clickAcrossRefresh(page.locator('#leave-sect-confirm button[onclick="confirmLeaveSect()"]'));
            assert.equal(await page.evaluate(()=>game.sect),null);assert.equal(await page.locator('#disciples-section').count(),0);
        });
        await check('Кнопка поручения сдаёт только недостающие пилюли и сразу выдаёт награду',async()=>{
            await page.evaluate(()=>{
                game.reset();game.stop();game.selectSpiritualRoot('common');
                game.realmIndex=3;game.subLevel=1;game.years=100;
                game.sect={id:'moon_lake',rank:0,contribution:0};
                game.pills=6;game.stones=0;game.flags.pillsDonated=0;
                Math.random=()=>.5;
                const excludes=SECTS.find(s=>s.id==='moon_lake').missions.filter(id=>id!=='donate_pills_sect');
                game.sectMissions=[game._generateOneMission(excludes)];
                switchTab('sect');updateUI();
                game.donatePills(2);game.pills=3;updateTickUI();
            });
            const action=page.locator('.sect-mission-card[data-index="0"] .sect-mission-action button');
            assert.equal(await action.getAttribute('onclick'),'game.donatePillsForMission(0)');
            assert.equal(await action.innerText(),'Пожертвовать 4');
            assert.equal(await action.isEnabled(),false);
            assert.match(await action.getAttribute('title'),/Требуется 4 пилюли \(есть 3\)/);
            assert.equal(await page.evaluate(()=>game.pills),3);
            await page.evaluate(()=>{game.pills=4;updateTickUI();});
            assert.equal(await action.isEnabled(),true);
            await action.click();
            assert.deepEqual(await page.evaluate(()=>({
                pills:game.pills,donated:game.flags.pillsDonated,contribution:game.sect.contribution,
                stones:game.stones,completed:game.flags.sectMissionsCompleted,cooldown:game.sectMissions[0].cooldown
            })),{pills:0,donated:6,contribution:73,stones:19,completed:1,cooldown:20});
            await page.waitForFunction(()=>document.querySelector('.sect-mission-card[data-index="0"] .sect-mission-action button')?.disabled);
            assert.equal(await page.locator('.sect-mission-card[data-index="0"] .sect-mission-action button').isEnabled(),false);
        });
        await check('Пять коротких карточек и действующие бонусы школ помещаются при ширине 1366 и 1920',async()=>{
            const previous=page.viewportSize();
            for(const [width,height] of [[1366,768],[1920,1080]]){
                await page.setViewportSize({width,height});
                const ids=await page.evaluate(()=>{
                    game.reset();game.stop();game.selectSpiritualRoot('common');
                    game.realmIndex=7;game.prestige.totalRebirths=3;
                    game.milestones.push('win_combat','ten_breakthroughs');
                    switchTab('sect');updateUI();
                    return SECTS.map(s=>s.id);
                });
                const cards=page.locator('#sects-list .sect-card');
                assert.equal(await cards.count(),5);
                assert.ok(await cards.evaluateAll(items=>items.every(c=>c.scrollWidth<=c.clientWidth+1
                    && c.getBoundingClientRect().bottom<=innerHeight && c.querySelector('button')?.innerText==='Вступить')));
                assert.doesNotMatch((await cards.allInnerTexts()).join(' '),/Рост Дао|Чертежи|каждые 5 лет|без бонуса|%|→/i);
                for(const id of ids){
                    const link=cards.locator(`[href="wiki.html#sects/${id}"]`);
                    assert.equal(await link.getAttribute('target'),'_blank');
                    assert.equal(await link.getAttribute('rel'),'noopener');
                }
                for(const id of ids){
                    const practice=await page.evaluate(id=>{
                        game.sect={id,rank:0,contribution:0};game.daoLevel=0;
                        updateUI();updateTickUI();
                        return _v2SectTrainingText(SECTS.find(s=>s.id===id));
                    },id);
                    const header=page.locator('.sect-active-header');
                    assert.equal(await header.locator('.sect-guide').getAttribute('href'),'wiki.html#sects/'+id);
                    assert.ok((await header.innerText()).includes(practice));
                    assert.match(await header.innerText(),/Вклад: 0 \/ \d+/);
                    assert.doesNotMatch(await header.innerText(),/Чертежи|каждые 5 лет|Для повышения/);
                    const bonuses=page.locator('.sect-active-bonuses');
                    assert.match(await bonuses.innerText(),/Вклад за поручения ×1/);
                    if(id==='abyss_cult')assert.match(await bonuses.innerText(),/Шанс прорыва −15 п\. п\./);
                    assert.ok(await page.locator('#sects-list').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
                }
            }
            await page.setViewportSize(previous);
        });
        await check('Повышение сразу на два ранга показывает новую технику и не повторяет известный чертёж',async()=>{
            await page.evaluate(()=>{
                game.reset();game.stop();game.selectSpiritualRoot('common');game.realmIndex=7;
                game.milestones.push('ten_breakthroughs');game.prestige.karmaUpgrades.formationRank=1;
                game.prestige.unlockedFormations.push('wisdomLibrary');
                switchTab('sect');game.joinSect('moon_lake');updateUI();
                game.sect.contribution=getSectRanks('moon_lake')[2].contribution;
                game._syncSectRank();renderSects();updateUI();
            });
            const notice=page.locator('.sect-rankup-overlay');
            assert.equal(await notice.count(),1);
            assert.match(await notice.innerText(),/Вклад за поручения ×1 → ×1,5/);
            assert.match(await notice.innerText(),/Места в мастерской 0 → 2/);
            assert.match(await notice.innerText(),/Техника · /);
            assert.doesNotMatch(await notice.innerText(),/Чертёж/);
            await notice.locator('button').click();
            await page.evaluate(()=>renderSects());
            assert.equal(await notice.count(),0);
        });
        await check('Чертежи Культа появляются при получении и сохраняются после выхода при нулевом Дао',async()=>{
            const altar=page.locator('[data-formation-card="absorptionAltar"]');
            const selectCircle=page.locator('[data-formation-select="wardCircle"]');
            const circleCard=page.locator('[data-formation-card="wardCircle"]');
            for(const [discount,rank] of [[0,'Старейшина'],[1,'Ядровой Ученик']]){
                await page.evaluate(discount=>{
                    game.reset();game.stop();game.selectSpiritualRoot('common');
                    game.realmIndex=7;game.prestige.totalRebirths=2;game.prestige.lastBody='merchant_son';
                    game.stones=10000;game.prestige.karmaUpgrades.formationRank=discount;
                    switchTab('sect');updateUI();
                },discount);
                assert.equal(await page.locator('.sect-formation-plans').count(),0);
                assert.equal(await altar.count(),0);
                assert.equal(await circleCard.count(),0);
                assert.ok(await page.evaluate(()=>game.joinSect('abyss_cult')));
                assert.match(await altar.textContent(),/Алтарь Поглощения/);
                assert.equal(await circleCard.count(),0);
                assert.equal(await selectCircle.count(),0);
                assert.equal(await page.locator('#formations-list .v2-formations-rule').count(),0);
                for(let step=0;step<3-discount;step++){
                    assert.equal(await circleCard.count(),0);
                    assert.equal(await selectCircle.count(),0);
                    assert.ok(await page.evaluate(()=>game.donateStones(game.getSectDonationToRank('stones'))));
                }
                assert.equal(await page.evaluate(()=>game.daoLevel),0);
                assert.equal(await page.evaluate(()=>game.getCurrentSectRank().name),rank);
                assert.match(await circleCard.textContent(),/Круг Подавления Демонов/);
                assert.equal(await page.locator('.sect-formation-plans').count(),0);
                const notice=page.locator('.sect-rankup-overlay');
                assert.match(await notice.innerText(),new RegExp(rank));
                assert.match(await notice.innerText(),/Чертёж · Круг Подавления Демонов/);
                assert.doesNotMatch(await notice.innerText(),/Алтарь Поглощения/);
                await notice.locator('button').click();
                assert.equal(await selectCircle.count(),1);
                assert.equal(await page.locator('#formations-list .v2-formations-rule').count(),0);
                await page.evaluate(()=>switchTab('cultivation'));
                assert.equal(await selectCircle.isVisible(),true);
                assert.doesNotMatch(await circleCard.innerText(),/Старт 0|Ур\. 8 \/ 12 \/ 16/);
                assert.match(await selectCircle.innerText(),/бесплатно/);
                assert.doesNotMatch(await selectCircle.getAttribute('title'),/Пересмотр пути/);
                await page.evaluate(()=>switchTab('sect'));
                assert.ok(await page.evaluate(()=>game.leaveSect()));
                assert.match(await circleCard.textContent(),/Круг Подавления Демонов/);
                assert.equal(await page.evaluate(()=>game.joinSect('abyss_cult')),false);
                assert.ok(await page.evaluate(()=>game.joinSect('jade_purity')));
                await page.evaluate(()=>switchTab('cultivation'));
                assert.equal(await selectCircle.isVisible(),true);
            }
        });
        await check('Подсказки Скрытой секты показывают реальную скорость Дао без прежнего штрафа',async()=>{
            await page.evaluate(()=>{
                game.reset();game.stop();game.selectSpiritualRoot('common');
                game.realmIndex=7;game.prestige.totalRebirths=3;game.daoLevel=0;
                switchTab('sect');updateUI();
            });
            const hiddenCard=page.locator('.sect-card').filter({hasText:'Скрытая Секта'});
            assert.match(await hiddenCard.innerText(),/Рекорды других школ/);
            assert.doesNotMatch(await hiddenCard.innerText(),/×0[.,]5/);
            await page.evaluate(()=>{game.sect={id:'hidden_hermit',rank:0,contribution:0};updateUI();});
            assert.match(await page.locator('.sect-active-header').innerText(),/Любая тренировка, кроме медитации/);
            const daoTip=await page.locator('#tip-dao-bar').innerText();
            assert.match(daoTip,/Любая тренировка: \+3 опыта\/год/);
            assert.doesNotMatch(daoTip,/×0[.,]5/);
            assert.equal(await page.locator('.sect-mirror').count(),0);
            assert.doesNotMatch(await page.locator('.sect-active-bonuses').innerText(),/с 12 ур\.|0\/5|Зеркало откроется/);
            await page.evaluate(()=>{
                const rank=getSectRanks(game.sect.id)[2];
                game.realmIndex=rank.realmReq;game.sect.contribution=rank.contribution;
                game._syncSectRank(false);renderSects();
            });
            assert.ok(await page.evaluate(()=>game.hasTechnique(MIRROR_TECHNIQUE)));
            assert.equal(await page.locator('.sect-mirror').count(),0);
            const mirror=page.locator('#tech-card-dao_heart_mirror');
            await page.evaluate(()=>{switchTab('techniques');updateUI();});
            assert.match(await mirror.innerText(),/Скорость обучения/);
            assert.doesNotMatch(await mirror.innerText(),/Выбор отражения/);
            await page.evaluate(()=>{game.prestige.mirrorLessons=['jade_purity'];game.prestige.daoLevels.jade_purity=12;updateUI();});
            assert.match(await mirror.innerText(),/Выбор отражения во вкладке секты/);
            await page.evaluate(()=>{switchTab('sect');updateUI();});
            assert.equal(await page.locator('[data-mirror="jade_purity"]').isVisible(),true);
            assert.match(await page.locator('.sect-hidden-paths').innerText(),/Вода 12 · накопление ци \+10%/);
            assert.ok(await page.evaluate(()=>game.chooseMirror('jade_purity')));
            assert.match(await page.locator('.sect-mirror').innerText(),/Нефритовый Барьер Духа/);
            assert.equal(await page.locator('.sect-mirror-choice').count(),0);
        });
        await check('Боевой путь сокращает порог испытания без счётчика на карточке',async()=>{
            await page.evaluate(()=>{
                game.reset();game.stop();game.selectSpiritualRoot('common');
                game.realmIndex=7;game.stones=10000;game.daoEssence=1000;game.artifactDust=1000;
                game.prestige.lastBody='wandering_warrior';
                game.sect={id:'crimson_flame',rank:0,contribution:0};
                game.expeditionCompletions={spirit_forest:4,beast_cave:4,heavenly_auction:4};
                switchTab('sect');updateUI();
            });
            assert.match(await page.locator('.sect-active-bonuses').innerText(),/Походы до углубления −10%/);
            await page.evaluate(()=>switchTab('expeditions'));
            assert.deepEqual(await page.evaluate(()=>['spirit_forest','beast_cave','heavenly_auction'].map(id=>game.getLocationAscensionRequirement(id,1))),[8,8,10]);
            assert.doesNotMatch(await page.locator('#expeditions-list').innerText(),/успешных походов/);
            assert.doesNotMatch(await page.locator('.expedition-card[data-location="spirit_forest"]').innerText(),/Сердце Древнего Леса|Корень Мира|Восстановление Древесной Ци/);
            const width=await page.locator('.expedition-card[data-location="spirit_forest"]').evaluate(card=>({
                card:card.getBoundingClientRect().width,content:card.scrollWidth
            }));
            assert.ok(width.content<=width.card+2);
            await page.setViewportSize({width:390,height:900});
            const mobileWidth=await page.locator('.expedition-card[data-location="spirit_forest"]').evaluate(card=>({
                card:card.getBoundingClientRect().width,content:card.scrollWidth
            }));
            assert.ok(mobileWidth.content<=mobileWidth.card+2);
            await page.setViewportSize({width:1280,height:900});
            await page.evaluate(()=>{
                game.expeditionCompletions.spirit_forest=8;
                game.adventureRumors=[{id:'ascend_spirit_forest',appearedYear:game.years}];
                game.prestige.lastBody='peasant';game.sect.id='jade_purity';
                renderExpeditions();renderAdventures();
            });
            assert.match(await page.locator('.expedition-card[data-location="spirit_forest"]').innerText(),/Первое испытание доступно/);
            assert.equal(await page.locator('.adventure-rumor button').first().isEnabled(),true);
        });
        assert.deepEqual(errors,[]);console.log(`${passed} current sect UI scenarios passed,0 page errors`);
    } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
