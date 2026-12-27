// Предпросмотр и перенос используют один список предметов и один расчёт дара.
Object.assign(game, {
    getArtifactInheritance(bodyId, ringSlots = 0, armorFirst = false) {
        const freeSlots = this.getActiveBodyPerks(bodyId).freeUpgradeLevel || 0;
        const slots = (this.prestige.karmaUpgrades.artifactMemory || 0) + freeSlots;
        const equipped = new Set(Object.values(this.equippedArtifacts).filter(Boolean).map(a => a.id));
        const sorted = this.artifacts.filter(a => !a.secondBreath).sort((a,b) =>
            (b.transcend || 0) - (a.transcend || 0) || (b.enhance || 0) - (a.enhance || 0)
            || ARTIFACT_TIER_ORDER.indexOf(b.tier) - ARTIFACT_TIER_ORDER.indexOf(a.tier));
        const candidates = sorted.filter(a => equipped.has(a.id));
        const armor = candidates.find(a => a.slot === 'armor' && a.effects.lifespan > 0);
        const canPrioritize = !!(this.prestige.moonArmorPriority && slots && armor && candidates.length > slots);
        if (canPrioritize && armorFirst) {
            candidates.splice(candidates.indexOf(armor), 1);
            candidates.unshift(armor);
        }
        const worn = candidates.slice(0, slots);
        // Сначала надеваем вещи по Памяти. Кольцо заполняем лучшими из оставшихся.
        const ring = sorted.filter(a => !worn.includes(a)).slice(0, ringSlots);
        return { slots, freeSlots, worn, ring, armor, canPrioritize };
    },

    getLegacyTechniques() {
        // Память не выдаёт свиток, поэтому доступность новой техники по ступени
        // здесь не проверяется. Ученик и Отшельник не переносят уникальные техники тел и школ.
        return this.techniques.map(id => TECHNIQUES.find(t => t.id === id))
            .filter(t => t && !['body', 'sect'].includes(t.source) && this.techLevels[t.id] >= 2)
            .sort((a,b) => this.techLevels[b.id] - this.techLevels[a.id]);
    },

    getLegacyTrainingMultiplier(techId) {
        const memory = this.bodyLegacy;
        return memory?.trainingId && memory.trainingId === techId && !this.flags.hiddenMemorySpent?.[techId]
            && (this.techLevels[techId] || 1) < memory.trainingTarget ? 2 : 1;
    },

    getRebirthInheritance(bodyId = this.pendingRebirth?.bodyId || "peasant") {
        const pending = this.pendingRebirth;
        const from = pending?.closingBodyId || this.prestige.lastBody || "peasant";
        const qualified = pending?.qualifiedLife ?? this.isCurrentLifeQualified();
        const old = this.getActiveBodyPerks(from);
        const next = this.getActiveBodyPerks(bodyId);
        const equipment = this.getArtifactInheritance(bodyId, old.carryArtifacts, pending?.armorFirst);
        const transfer = {
            from, qualified, equipment, options: [], legacy: null,
            moon: qualified && this.sect?.id === "moon_lake" ? (this.flags.moonSealed || []).map(b => ({ ...b })) : [],
            stones: 0, pills: 0, luck: 0, scrolls: 0,
            dust: Math.floor(this.artifactDust * (old.carryOver || 0)),
            essence: Math.floor(this.daoEssence * (old.carryOver || 0)),
            will: old.keepFailstacks ? this.enhanceFailstacks : 0,
        };
        // Ранее заработанные права кольца, Алхимика и Кузнеца сохраняют прежние условия.
        if (!qualified) return transfer;
        switch (from) {
            case "peasant":
                transfer.pills = this.pills > 0 ? 1 : 0;
                break;
            case "merchant_son":
                transfer.stones = Math.min(100, Math.floor(this.stones / 10));
                break;
            case "wanderer_disciple":
            case "dao_hermit": {
                transfer.options = this.getLegacyTechniques();
                const extraTraining = t => Math.min(HIDDEN_TRAINING_LIMIT, this.techLevels[t.id]) > this.getHiddenTrainingRecord(t.id);
                const tech = transfer.options.find(t => t.id === pending?.legacyTechniqueId)
                    || (from === "wanderer_disciple" && transfer.options.find(extraTraining)) || transfer.options[0];
                if (!tech) break;
                transfer.legacy = from === "wanderer_disciple"
                    ? { trainingId: tech.id, trainingTarget: Math.min(HIDDEN_TRAINING_LIMIT, this.techLevels[tech.id]) }
                    : { familiarId: tech.id };
                break;
            }
            case "demon_heir": {
                // Унаследованная мощь не участвует в расчёте нового дара.
                const own = this.getCombatPower() - (this.bodyLegacy?.combatPower || 0);
                transfer.legacy = { combatPower: Math.min(20, Math.max(1, Math.floor(own / 10))) };
                break;
            }
            case "sect_genius":
                if (!next.startRank) transfer.legacy = { recommendation: true };
                break;
            case "fortune_child":
                transfer.luck = 2;
                break;
            case "heavens_child":
                transfer.legacy = { travelCredit: 30 };
                break;
            case "ancient_reincarnation":
                transfer.legacy = { firstFormation: true };
                break;
            case "golden_arhat":
                transfer.scrolls = this.daoScrolls > 0 ? 1 : 0;
                break;
        }
        return transfer;
    },

    chooseBodyLegacy(techId) {
        if (!this.pendingRebirth || !this.getRebirthInheritance().options.some(t => t.id === techId)) return false;
        this.pendingRebirth.legacyTechniqueId = techId;
        saveGame();
        return true;
    },

    prioritizeLifeArmor(enabled) {
        if (!this.pendingRebirth || typeof enabled !== "boolean" || !this.getRebirthInheritance().equipment.canPrioritize) return false;
        this.pendingRebirth.armorFirst = enabled;
        saveGame();
        return true;
    },
});
