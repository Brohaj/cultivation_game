// ============================================================
// GAME/ARTIFACTS.JS — Артефакты: генерация, экипировка, заточка, разбор
// Зависит от: game/state.js, data/artifacts.js
// ============================================================

Object.assign(game, {
    // === ГЕНЕРАЦИЯ АРТЕФАКТА ===

    generateArtifact(forceTier, forceSlot) {
        const tier = forceTier || this._rollArtifactTier();
        const tierData = ARTIFACT_TIERS[tier];
        const slot = forceSlot || ARTIFACT_SLOTS[Math.floor(Math.random() * ARTIFACT_SLOTS.length)];

        const prefixes = ARTIFACT_PREFIXES[tier];
        const suffixes = ARTIFACT_SUFFIXES[slot];
        const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
        const suffix = suffixes[Math.floor(Math.random() * suffixes.length)];

        const pool = ARTIFACT_EFFECT_POOLS[slot];
        const isHighTier = (tier === "epic" || tier === "legendary" || tier === "divine");
        const numEffects = isHighTier ? 2 : 1;
        const shuffled = [...pool].sort(() => Math.random() - 0.5);
        const chosen = shuffled.slice(0, Math.min(numEffects, pool.length));

        // Редкий бонусный эффект (только epic+, эпоха Сумерки Богов+)
        const era = this.getCurrentEra();
        const rareUnlocked = era && ERAS.indexOf(era) >= ERAS.findIndex(e => e.id === "twilight");
        const rareEffRaw = ARTIFACT_RARE_EFFECTS[slot];
        if (isHighTier && rareEffRaw && numEffects >= 2 && rareUnlocked) {
            const rareEffs = Array.isArray(rareEffRaw) ? [...rareEffRaw].sort(() => Math.random() - 0.5) : [rareEffRaw];
            for (const re of rareEffs) {
                if (Math.random() < re.chance) {
                    chosen[chosen.length - 1] = re;
                    break;
                }
            }
        }

        const effects = {};
        for (const eff of chosen) {
            const range = eff.max - eff.min;
            const tierMin = eff.min + range * 0.5;
            const tierMax = eff.max;
            const rawVal = tierMin + Math.random() * (tierMax - tierMin);
            effects[eff.key] = Math.round(rawVal * tierData.mult * 10) / 10;
        }

        // Нейминг PoE-стиль:
        // 1 стат (common-rare): "[Тир-Префикс] Базовое_Имя Суффикс"  → "Грозовой Меч Силы"
        // 2 стата (epic+):      "[Стат-Аффикс] Базовое_Имя Суффикс"  → "Разящий Меч Удачи"
        let name;
        if (chosen.length >= 2 && ARTIFACT_STAT_AFFIXES[chosen[0].key]) {
            const affixByTier = ARTIFACT_STAT_AFFIXES[chosen[0].key][tier];
            const affix = affixByTier || ARTIFACT_STAT_AFFIXES[chosen[0].key].epic;
            const statSuffix = ARTIFACT_EFFECT_SUFFIXES[chosen[1].key] || "";
            name = `${affix[suffix.g]} ${suffix.name}${statSuffix ? ` ${statSuffix}` : ""}`;
        } else {
            const statSuffix = chosen[0] && ARTIFACT_EFFECT_SUFFIXES[chosen[0].key]
                ? ` ${ARTIFACT_EFFECT_SUFFIXES[chosen[0].key]}`
                : "";
            name = `${prefix[suffix.g]} ${suffix.name}${statSuffix}`;
        }

        this._artifactIdSerial = (this._artifactIdSerial || 0) + 1;
        let artifactId = "art_" + Date.now() + "_" + this._artifactIdSerial + "_" + Math.floor(Math.random() * 10000);
        while (this.artifacts.some(artifact => artifact.id === artifactId)) artifactId += "_next";
        return {
            id: artifactId,
            name,
            slot,
            tier,
            effects,
            enhance: 0,              // уровень заточки +0..+10
            transcend: 0,            // уровень слияния 0..5 (PRI-PEN)
            investedEssence: 0,       // эссенция потраченная на УСПЕШНЫЕ заточки
            investedDust: 0,          // пыль потраченная на УСПЕШНЫЕ заточки
        };
    },

    _rollArtifactTier(qualityRolls = 1) {
        // Лучший из N бросков не выше этого качества, только если все N не выше него.
        // Одно случайное число сохраняет последовательность остальных наград.
        const roll = Math.random();
        const index = ARTIFACT_TIER_CDF.findIndex(limit => roll <= limit ** qualityRolls);
        return ARTIFACT_TIER_ORDER[index];
    },

    // === ИНВЕНТАРЬ ===

    grantSecondBreath() {
        if (this.gameOver || this.pendingRebirth || this.flags.secondBreathGranted
            || this.artifacts.some(a => a.secondBreath || a.id === "second_breath")) return false;
        const treasure = {
            id:"second_breath", name:"Второе Дыхание", tier:"epic", slot:"treasure",
            secondBreath:true, effects:{}, enhance:0, transcend:0, investedDust:0, investedEssence:0
        };
        if (!this.addArtifact(treasure)) return false;
        this.flags.secondBreathGranted = true;
        return this.equipArtifact(treasure.id);
    },

    hasArtifactSpace(forHuntTrophy = false) {
        const reserved = this.expedition?.mode === "hunt" && !forHuntTrophy ? 1 : 0;
        return this.artifacts.length < ARTIFACT_MAX_INVENTORY - reserved;
    },

    addArtifact(artifact, forHuntTrophy = false) {
        if (!this.hasArtifactSpace(forHuntTrophy)) {
            addLog(this.hasArtifactSpace(true) ? "Последнее место в инвентаре оставлено для трофея охоты."
                : "Инвентарь артефактов полон! Освободите место.", "danger");
            return false;
        }
        this.artifacts.push(artifact);
        const tierData = ARTIFACT_TIERS[artifact.tier];
        const important = forHuntTrophy || ARTIFACT_TIER_ORDER.indexOf(artifact.tier) >= ARTIFACT_TIER_ORDER.indexOf("rare");
        addLog(`Получен артефакт: ${artifact.name} (${tierData.name})`, "reward", { important });
        this.checkMilestonesById("first_artifact", "artifact_rare", "artifact_epic", "artifact_legendary", "artifact_divine");
        return true;
    },

    removeArtifact(artifactId) {
        const equipped = this.equippedArtifacts;
        let affectsTime = false;
        for (const slot of ARTIFACT_SLOTS) {
            if (equipped[slot] && equipped[slot].id === artifactId) {
                affectsTime = !!equipped[slot].effects.timeSpeed;
                equipped[slot] = null;
                break;
            }
        }
        this.artifacts = this.artifacts.filter(a => a.id !== artifactId);
        if (affectsTime) this.refreshTimers();
    },

    // === ЭКИПИРОВКА ===

    equipArtifact(artifactId) {
        if (this.gameOver || this.pendingRebirth) return false;
        const artifact = this.artifacts.find(a => a.id === artifactId);
        if (!artifact) return false;
        const current = this.equippedArtifacts[artifact.slot];
        if (current && current.id === artifactId) return false;
        this.equippedArtifacts[artifact.slot] = artifact;
        if (this.flags.secondBreath) this.syncSecondBreath();
        addLog(`Экипирован: ${artifact.name}`, "system");
        this.checkMilestonesById("full_equipment", "four_tri");
        this.checkPowerMilestones();
        if (artifact.effects.timeSpeed || (current && current.effects.timeSpeed)) this.refreshTimers();
        return true;
    },

    unequipArtifact(slot) {
        if (this.gameOver || this.pendingRebirth) return false;
        if (!this.equippedArtifacts[slot]) return false;
        const art = this.equippedArtifacts[slot];
        const name = art.name;
        const hadTimeSpeed = art.effects.timeSpeed;
        this.equippedArtifacts[slot] = null;
        addLog(`Снят: ${name}`, "system");
        if (hadTimeSpeed) this.refreshTimers();
        return true;
    },

    // === ЗАТОЧКА (Enhancement, BDO-style) ===

    getEnhanceCost(artifact) {
        if (!artifact || artifact.secondBreath === true || artifact.enhance >= ENHANCE_MAX || (artifact.transcend || 0) > 0) return null;
        const row = ENHANCE_TABLE[artifact.enhance];
        return { essence: row.essence, dust: row.dust, chance: row.chance, croneStones: row.croneStones };
    },

    getEnhanceChance(artifact) {
        if (!artifact || artifact.secondBreath === true) return 0;
        const row = ENHANCE_TABLE[artifact.enhance];
        if (!row) return 0;
        // Кузнец Древних: бонус к шансу заточки
        const perks = this.getActiveBodyPerks();
        const enhanceBonus = perks.enhanceBonus || 0;
        const scrollBonus = (this.scrollFailstacksApplied || 0) * 0.02; // каждый свиток = +2%
        // Штраф тира: выше тир = ниже шанс
        const penalty = ENHANCE_TIER_PENALTY[artifact.tier] || 0;
        return Math.min(1.0, Math.max(0.01, row.chance - penalty + this.enhanceFailstacks * 0.02 + scrollBonus + enhanceBonus));
    },

    onArtifactEnhanced(artifact) {
        if (this.sect?.id === "moon_lake" && artifact.enhance >= 5
            && ARTIFACT_TIER_ORDER.indexOf(artifact.tier) >= ARTIFACT_TIER_ORDER.indexOf("rare")) {
            this.flags.moonTempered = true;
        }
        if (this.flags.secondBreath) this.syncSecondBreath();
    },

    enhanceArtifact(artifactId, useCrone, useGuard = false) {
        if (this.gameOver || this.pendingRebirth) return { success: false, reason: "closedLife" };
        const artifact = this.artifacts.find(a => a.id === artifactId);
        if (!this.getEnhanceCost(artifact)) return { success: false, reason: "max" };

        const row = ENHANCE_TABLE[artifact.enhance];
        if (this.daoEssence < row.essence) return { success: false, reason: "essence" };
        if (this.artifactDust < row.dust) return { success: false, reason: "dust" };
        if (useGuard) {
            if (!useCrone || !row.croneStones || !this.spendMoonSupply("guard")) return { success: false, reason: "guard" };
        } else if (useCrone && this.stones < row.croneStones) {
            return { success: false, reason: "stones" };
        }

        // Оплата материалов
        this.daoEssence -= row.essence;
        this.artifactDust -= row.dust;
        if (useCrone && !useGuard && row.croneStones > 0) {
            this.stones -= row.croneStones;
        }

        const chance = this.getEnhanceChance(artifact);
        const roll = Math.random();

        if (roll < chance) {
            // УСПЕХ
            artifact.enhance++;
            this.onArtifactEnhanced(artifact);
            artifact.investedEssence += row.essence;
            artifact.investedDust += row.dust;
            this.enhanceFailstacks = 0;
            this.scrollFailstacksApplied = 0;
            addLog(`\u2728 Заточка успешна! ${artifact.name} +${artifact.enhance}`, "breakthrough");
            this.checkMilestonesById("artifact_enhance_5", "artifact_enhance_10");
            this.checkPowerMilestones();
            if (artifact.effects.timeSpeed) this.refreshTimers();
            saveGame();
            return { success: true, level: artifact.enhance };
        } else {
            // ПРОВАЛ — свитки НЕ пропадают, только обычные фейлстаки растут
            this.enhanceFailstacks++;
            addLog(`Заточка провалилась! Воля Дао: ${this.enhanceFailstacks}`, "danger");
            this.checkMilestonesById("failstacks_30");

            // Даунгрейд (если не защищён кронкой)
            if (!useCrone || row.croneStones === 0) {
                // Кузнец Древних: safeEnhance — нет даунгрейда до +N
                const perks2 = this.getActiveBodyPerks();
                if (perks2.safeEnhance && artifact.enhance <= perks2.safeEnhance) {
                    addLog("Мастерство Кузнеца защитило артефакт от падения!", "system", { important: true });
                } else {
                    let downgradeChance = getEnhanceDowngradeChance(artifact.enhance);
                    // Кузнец Древних ★1: downgradeReduction — снижение шанса даунгрейда
                    if (perks2.downgradeReduction) {
                        downgradeChance = Math.max(0, downgradeChance * (1 - perks2.downgradeReduction));
                    }
                    if (downgradeChance > 0 && Math.random() < downgradeChance) {
                        artifact.enhance = Math.max(0, artifact.enhance - 1);
                        addLog(`${artifact.name} упал до +${artifact.enhance}!`, "danger");
                        if (artifact.effects.timeSpeed) this.refreshTimers();
                        saveGame();
                        return { success: false, downgraded: true, level: artifact.enhance };
                    }
                }
            } else if (useCrone && row.croneStones > 0) {
                addLog(useGuard ? "Защита Лунного Озера сохранила уровень заточки." : "Духовные камни защитили артефакт от падения.", "system", { important: true });
            }

            saveGame();
            return { success: false, downgraded: false, level: artifact.enhance };
        }
    },

    // === СЛИЯНИЕ (Transcend) ===

    getTranscendMult(transcend) {
        return TRANSCEND_MULTS[transcend || 0] || 1;
    },

    // Полный множитель: экспоненциальная заточка × transcend (PRI=×2, DUO=×3, TRI=×4, TET=×6, PEN=×8)
    getArtifactEffectMult(artifact) {
        return this.getEnhanceMult(artifact.enhance) * this.getTranscendMult(artifact.transcend);
    },

    // Список кандидатов для слияния (тот же transcend, любой слот)
    // transcend 0: оба должны быть +10. transcend 1+: заточка не важна.
    getFusionCandidates(artifactId) {
        const artifact = this.artifacts.find(a => a.id === artifactId);
        if (!artifact || artifact.secondBreath === true) return [];
        const t = artifact.transcend || 0;
        if (t >= TRANSCEND_MAX) return [];
        if (t === 0 && artifact.enhance < ENHANCE_MAX) return [];
        return this.artifacts.filter(a =>
            a.id !== artifactId && a.secondBreath !== true &&
            (a.transcend || 0) === t &&
            (t > 0 || a.enhance >= ENHANCE_MAX)
        );
    },

    getFusionCost(artifact) {
        if (!artifact || artifact.secondBreath === true) return null;
        const t = artifact.transcend || 0;
        if (t >= TRANSCEND_MAX || (t === 0 && artifact.enhance < ENHANCE_MAX)) return null;
        const cost = TRANSCEND_COST[t];
        const discount = this.getActiveBodyPerks().fusionDiscount || 0;
        return { essence: Math.ceil(cost.essence * (1 - discount)), dust: Math.ceil(cost.dust * (1 - discount)), extract: 1 };
    },

    canFuseArtifact(artifactId) {
        if (this.gameOver || this.pendingRebirth || this.flags.abyssDemonChoice === "pending") return false;
        const cost = this.getFusionCost(this.artifacts.find(a => a.id === artifactId));
        return !!cost && this.daoEssence >= cost.essence && this.artifactDust >= cost.dust
            && this.getMoonSupply("extract") >= cost.extract && this.getFusionCandidates(artifactId).length > 0;
    },

    fuseArtifacts(keepId, consumeId) {
        if (this.gameOver || this.pendingRebirth) return false;
        const keep = this.artifacts.find(a => a.id === keepId);
        const cost = this.getFusionCost(keep);
        if (!cost || this.daoEssence < cost.essence || this.artifactDust < cost.dust) return false;
        if (!this.getFusionCandidates(keepId).some(a => a.id === consumeId)) return false;
        const t = keep.transcend || 0;

        // Оплата
        if (!this.spendMoonSupply("extract")) return false;
        this.daoEssence -= cost.essence;
        this.artifactDust -= cost.dust;

        // Снять расходный с экипировки если надет
        for (const slot of ARTIFACT_SLOTS) {
            if (this.equippedArtifacts[slot]?.id === consumeId) {
                this.equippedArtifacts[slot] = null;
                break;
            }
        }

        // Удалить расходный
        this.artifacts = this.artifacts.filter(a => a.id !== consumeId);

        // Повысить (заточка сохраняется — жертва артефакта и ресурсов достаточная цена)
        keep.transcend = t + 1;
        // keep.enhance сохраняется
        keep.investedEssence = 0;
        keep.investedDust = 0;
        if (this.flags.secondBreath) this.syncSecondBreath();

        const newName = TRANSCEND_NAMES[keep.transcend];
        addLog(`\u2728 Слияние успешно! ${keep.name} → ${newName}!`, "breakthrough");
        this.checkMilestonesById("artifact_transcend", "artifact_tri", "four_tri");
        this.checkPowerMilestones();
        this.refreshTimers();
        saveGame();
        updateUI();
        return true;
    },

    // === РАЗБОР АРТЕФАКТА ===

    getDisassembleReward(artifact) {
        if (artifact.secondBreath) return { dust: 0, essence: 0 };
        const baseDust = DISASSEMBLE_DUST[artifact.tier] || 1;
        const baseEssence = (typeof DISASSEMBLE_ESSENCE !== "undefined" ? DISASSEMBLE_ESSENCE[artifact.tier] : 0) || 0;
        const transcendBonus = (artifact.transcend || 0) * baseDust * 2;
        const refundDust = Math.floor((artifact.investedDust || 0) * 0.5);
        const refundEssence = Math.floor((artifact.investedEssence || 0) * 0.5);
        let dust = baseDust + transcendBonus;
        let essence = baseEssence + transcendBonus;
        // Перки усиливают добычу, но не возврат вложенных ресурсов.
        const perks = this.getActiveBodyPerks();
        if (perks.disassembleBonus) {
            dust = Math.floor(dust * (1 + perks.disassembleBonus));
            essence = Math.floor(essence * (1 + perks.disassembleBonus));
        }
        // Бонус Дао секты к разбору (Лунное Озеро)
        const sectDisBonus = this.getSectBonus("disassembleBonus");
        if (sectDisBonus > 0) {
            // У Пути Алхимии целые проценты. При умножении на 1.15 терялась
            // единица пыли даже при разборе божественной вещи (200 → 229).
            const percent = 100 + Math.round(sectDisBonus * 100);
            dust = Math.floor(dust * percent / 100);
            essence = Math.floor(essence * percent / 100);
        }
        return { dust: dust + refundDust, essence: essence + refundEssence };
    },

    getDisassemblePreview(artifact) {
        if (artifact.secondBreath) return { dust: 0, essence: 0, dao: 0 };
        const dao = this.sect?.id === "moon_lake" && !this.gameOver && !this.pendingRebirth
            ? Math.min(DISASSEMBLE_DAO[artifact.tier] || 0, this.getDaoProgressRoom()) : 0;
        return { ...this.getDisassembleReward(artifact), dao };
    },

    disassembleArtifact(artifactId) {
        if (this.gameOver || this.pendingRebirth) return false;
        const artifact = this.artifacts.find(a => a.id === artifactId);
        if (!artifact || artifact.secondBreath) return false;

        // Нельзя разобрать экипированный
        for (const slot of ARTIFACT_SLOTS) {
            if (this.equippedArtifacts[slot]?.id === artifactId) {
                addLog("Снимите артефакт перед разбором!", "system");
                return false;
            }
        }

        const reward = this.getDisassemblePreview(artifact);
        this._applyDisassembleReward([artifactId], reward);
        return true;
    },

    // В порядке инвентаря, как при последовательном разборе вручную. Новый
    // уровень Пути Алхимии усиливает материалы уже со следующего предмета.
    getBulkDisassemblePreview(maxTier, selection = null) {
        const max = BULK_DISASSEMBLE_TIERS.indexOf(maxTier);
        const result = { ids: [], dust: 0, essence: 0, dao: 0 };
        if (max < 0 || this.gameOver || this.pendingRebirth) return result;
        const equipped = new Set(ARTIFACT_SLOTS.map(slot => this.equippedArtifacts[slot]?.id));
        const preview = Object.create(this);
        for (const art of this.artifacts) {
            if (selection && !selection.has(art.id)) continue;
            if (art.secondBreath || art.enhance > 0 || art.transcend > 0 || equipped.has(art.id)) continue;
            const tier = BULK_DISASSEMBLE_TIERS.indexOf(art.tier);
            if (tier < 0 || tier > max) continue;
            const reward = preview.getDisassemblePreview(art);
            result.ids.push(art.id);
            result.dust += reward.dust;
            result.essence += reward.essence;
            if (reward.dao > 0) {
                result.dao += reward.dao;
                preview.daoProgress += reward.dao;
                preview._checkDaoLevelUp({preview: true});
            }
        }
        return result;
    },

    disassembleArtifacts(maxTier, selection = null) {
        const reward = this.getBulkDisassemblePreview(maxTier, selection);
        if (!reward.ids.length) return false;
        this._applyDisassembleReward(reward.ids, reward);
        return true;
    },

    _applyDisassembleReward(ids, reward) {
        // Оба действия разрешены только для снятых предметов.
        const removed = new Set(ids);
        if (this.sect?.id === "moon_lake") this.flags.moonSalvaged = Math.min(3, (this.flags.moonSalvaged || 0) + removed.size);
        this.artifacts = this.artifacts.filter(art => !removed.has(art.id));
        this.artifactDust += reward.dust;
        this.daoEssence += reward.essence;
        if (reward.dao > 0) {
            this.addDaoProgress(reward.dao);
            this.checkMilestones();
        }
    },

    // === СВИТКИ ВОЛИ ДАО ===

    useDaoScroll() {
        if (this.gameOver || this.pendingRebirth) return false;
        if (!this.daoScrolls || this.daoScrolls <= 0) return false;
        const maxScrolls = 10;
        if ((this.scrollFailstacksApplied || 0) >= maxScrolls) {
            addLog(`Уже применено ${maxScrolls} свитков (макс. +20%).`, "system");
            return false;
        }
        this.daoScrolls--;
        this.scrollFailstacksApplied = (this.scrollFailstacksApplied || 0) + 1;
        addLog(`Свиток Воли Дао применён! Бонус свитков: +${this.scrollFailstacksApplied * 2}% (${this.scrollFailstacksApplied}/${maxScrolls})`, "reward", { important: true });
        return true;
    },

    addDaoScroll(count) {
        this.daoScrolls = (this.daoScrolls || 0) + count;
        return count;
    },

    // === БОНУСЫ ===

    // Экспоненциальный бонус заточки: +5=×2.5, +10=×6.2
    getEnhanceMult(enhance) {
        const e = enhance || 0;
        if (e === 0) return 1;
        return Math.pow(1.2, e);
    },

    getArtifactBonus(effectKey) {
        let total = 0;
        for (const slot of ARTIFACT_SLOTS) {
            const art = this.equippedArtifacts[slot];
            if (!art || !art.effects[effectKey]) continue;
            total += art.effects[effectKey] * this.getArtifactEffectMult(art);
        }
        // Софт-кап для %-эффектов: после 50 растёт медленнее (pow 0.7)
        // Flat-эффекты (combatPower, spirit, strength) не капятся
        const FLAT_EFFECTS = ["combatPower", "spirit", "strength"];
        if (!FLAT_EFFECTS.includes(effectKey) && total > 0) {
            total = softcap(total, 50, 0.7);
        }
        return total;
    },

    getArtifactEffectNames(artifact) {
        const result = [];
        const enhanceMult = this.getArtifactEffectMult(artifact);
        for (const [key, val] of Object.entries(artifact.effects)) {
            let name = key;
            const pool = ARTIFACT_EFFECT_POOLS[artifact.slot];
            if (pool) {
                const found = pool.find(e => e.key === key);
                if (found) name = found.name;
            }
            // Редкие бонусные эффекты
            const rareRaw = ARTIFACT_RARE_EFFECTS[artifact.slot];
            if (rareRaw) {
                const rares = Array.isArray(rareRaw) ? rareRaw : [rareRaw];
                const found = rares.find(r => r.key === key);
                if (found) name = found.name;
            }
            const displayVal = Math.round(val * enhanceMult * 10) / 10;
            result.push({ name, value: displayVal, key });
        }
        return result;
    },

    // === ASCEND ТЕХНИК ===

    getTechAscendInfo(techId, usePill = false) {
        const tech = TECHNIQUES.find(t => t.id === techId);
        if (!tech) return null;
        const level = this.techLevels[techId] || 1;
        if (level < tech.maxLevel) return null; // не на макс уровне

        const row = TECH_ASCEND_TABLE.find(r => r.from === tech.tier);
        if (!row) return null; // уже на макс тире
        // Стоимость остаётся правдивой и в закрытой жизни; доступность отдельна.
        const perks = this.getActiveBodyPerks();
        const discount = perks.ascendDiscount || 0;
        const discountedEssence = discount > 0 ? Math.ceil(row.essence * (1 - discount)) : row.essence;
        if (this.gameOver || this.pendingRebirth) return { ...row, essence: discountedEssence, locked: true, closedLife: true };
        if (this._pendingInsightXP && this._pendingInsightXP[techId] > 0) {
            return { ...row, locked: true, insightPending: true };
        }
        if (row.eraReq && !this.hasReachedEra(row.eraReq)) return { ...row, locked: true, eraLocked: true };
        if (this.realmIndex < row.realmReq) return { ...row, locked: true };
        const info = { ...row, essence: discountedEssence, locked: false };
        if (usePill) {
            if (!this.getMoonSupply("ascend", techId)) return { ...info, locked: true, missingPill: true };
            info.essence = Math.max(0, discountedEssence - MOON_ASCEND_DISCOUNT);
        }
        if (this.getTechniqueEffects(tech).lifespan && this.isTechEquipped(techId)) {
            const lifespan = this.getTechBonus("lifespan", { id:techId, tier:row.to, level:1 });
            info.ageBefore = this.maxAge();
            info.ageAfter = this.maxAge(lifespan + this.getArtifactBonus("lifespan") * 0.01);
            info.lethal = info.ageAfter <= this.characterAge();
        }
        return info;
    },

    ascendTechnique(techId, usePill = false) {
        if (this.gameOver || this.pendingRebirth) return false;
        const info = this.getTechAscendInfo(techId, usePill);
        if (!info || info.locked) return false;
        if (this.daoEssence < info.essence) {
            addLog("Недостаточно Эссенции Дао!", "danger");
            return false;
        }

        const tech = TECHNIQUES.find(t => t.id === techId);
        if (!tech) return false;
        if (usePill && !this.spendMoonSupply("ascend", techId)) return false;

        // Динамические техники тоже должны сохранять исходные данные для сброса.
        rememberTechniqueOriginal(tech);
        this.daoEssence -= info.essence;
        // Повышение стартового качества за карму проходит отдельно.
        (this.flags.ascendedTechniques ||= {})[techId] = true;
        if (this.sect?.id === "moon_lake") this.flags.moonAscended = true;
        const oldName = tech.name;
        tech.tier = info.to;
        // Эволюция имени при вознесении
        if (tech.ascendNames && tech.ascendNames[info.to]) {
            tech.name = tech.ascendNames[info.to];
        }
        // Эволюция описания при вознесении
        if (tech.ascendDescriptions && tech.ascendDescriptions[info.to]) {
            tech.description = tech.ascendDescriptions[info.to];
        } else {
            // Авто-описание по тиру
            const autoDesc = {
                uncommon: `Техника окрепла. Ци течёт глубже, каждое движение — точнее.`,
                rare:     `Годы практики кристаллизовались в мастерство. Немногие постигают этот уровень.`,
                epic:     `Техника превзошла границы обычного. Воздух вибрирует при каждом применении.`,
                legendary:`Забытое искусство, возрождённое вашим постижением. Мир замирает, когда вы его применяете.`,
                divine:   `Вы не используете технику — вы стали ею. Грань между вами и Дао стёрлась.`,
            };
            if (autoDesc[info.to]) tech.description = autoDesc[info.to];
        }
        this.techLevels[techId] = 1;
        this.finishTechniqueMemory(techId);
        this.techXP[techId] = 0;
        if (this.flags.secondBreath) this.syncSecondBreath();
        this.refreshTimers();

        const tierNames = { uncommon: "Духовная", rare: "Мистическая", epic: "Небесная", legendary: "Священная", divine: "Божественная" };
        const tierLabel = tierNames[info.to] || info.to;
        if (tech.name !== oldName) {
            addLog(`\u2728 «${oldName}» трансформировалась в «${tech.name}»! [${tierLabel}]`, "breakthrough");
        } else {
            addLog(`\u2728 Техника «${tech.name}» вознесена! [${tierLabel}]`, "breakthrough");
        }
        this.checkMilestonesById("tech_divine");
        saveGame();
        return true;
    },

    // Сохранение/загрузка вознесённых тиров и имён
    _getAscendedTiers() {
        const result = {};
        for (const tech of TECHNIQUES) {
            if (TECHNIQUES_ORIGINAL_TIERS[tech.id] && tech.tier !== TECHNIQUES_ORIGINAL_TIERS[tech.id]) {
                result[tech.id] = tech.tier;
            }
        }
        return result;
    },

    _restoreAscendedTiers(map) {
        if (!map) return;
        for (const [techId, tier] of Object.entries(map)) {
            const tech = TECHNIQUES.find(t => t.id === techId);
            if (tech) {
                tech.tier = tier;
                if (tech.ascendNames && tech.ascendNames[tier]) {
                    tech.name = tech.ascendNames[tier];
                }
                if (tech.ascendDescriptions && tech.ascendDescriptions[tier]) {
                    tech.description = tech.ascendDescriptions[tier];
                } else {
                    const autoDesc = {
                        uncommon: "Техника окрепла. Ци течёт глубже, каждое движение — точнее.",
                        rare:     "Годы практики кристаллизовались в мастерство. Немногие постигают этот уровень.",
                        epic:     "Техника превзошла границы обычного. Воздух вибрирует при каждом применении.",
                        legendary:"Забытое искусство, возрождённое вашим постижением. Мир замирает, когда вы его применяете.",
                        divine:   "Вы не используете технику — вы стали ею. Грань между вами и Дао стёрлась.",
                    };
                    if (autoDesc[tier]) tech.description = autoDesc[tier];
                }
            }
        }
    },
});
