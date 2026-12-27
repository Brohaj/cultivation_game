// ============================================================
// EVENTS/REBIRTH.JS — События, связанные с перерождениями
// Флаги сбрасываются каждую жизнь — повторяются между жизнями
// Тайник использует prestige.lastLifeResources (ресурсы до перерождения)
// ============================================================

const REBIRTH_EVENTS = [
    // --- 1+ перерождение ---
    {
        id: "rebirth_dejavu",
        text: "У развилки ноги сами сворачивают с тропы. На старом дереве над дуплом вы различаете четыре точки, вырезанные в ряд.",
        type: "reward",
        condition: (g) => g.prestige.totalRebirths >= 1 && !g.flags.rebirth_dejavu,
        effect: (g) => {
            g.flags.rebirth_dejavu = true;
            g.spirit += 1;
            const trace = g.prestige.previousLife?.trace;
            const memories = {
                true_name: "В дупле спит лисёнок. Вы уже приоткрыли рот, чтобы позвать его по имени, но решили дать ему поспать.",
                gift: "В дупле лежит круглый камешек, бережно завёрнутый в рыжий мех. Словно кто-то вернул вам давний подарок.",
                fight: "На коре тянутся четыре глубокие борозды от когтей. На этот раз вы оставляете оружие в покое.",
                escaped: "Рыжий хвост мелькнул на двух тропах разом. Теперь вы замечаете, под какими лапами примялась трава.",
                waited: "Дети пускают по ручью повозки из коры. Последнюю, тридцатую, с берега подталкивает носом лис.",
                prisoner: "Трижды стучите по стволу. После паузы из дупла раздаются три удара. Там, где некогда лежал свиток, гнездится дятел.",
                letter: "В дупле свёрнут листок. Кто-то учит детей вести ци по кругу. До чего же знаком этот крючок в конце первого знака.",
                merchant: "На ветке болтается бечёвка с двумя петлями. Стоит потянуть за короткий конец, и вы снова видите лавку и мальчика в белом.",
                lotus: "Из дупла тянется молодой побег. На просвет в каждом листе видны золотые жилки.",
                golem: "В развилке ветвей застрял осколок нефрита. Тонкий корешок раздвинул камень надвое.",
            };
            const memory = memories[trace] || "Из дупла торчит обрывок выцветшей красной нити. Пальцы нащупывают его так же легко, как в то утро, когда вы пришли за хворостом.";
            return `${memory} +1 дух`;
        }
    },
    // --- 2+ перерождения ---
    {
        id: "rebirth_body_memory",
        text: "Вы поскользнулись на мокром камне и вдруг оказались в безупречной боевой стойке. На миг вернулось ощущение чужой ладони под локтем.",
        type: "reward",
        condition: (g) => g.prestige.totalRebirths >= 2 && !g.flags.rebirth_body_memory && g.realmIndex >= 2,
        effect: (g) => {
            g.flags.rebirth_body_memory = true;
            g.strength += 1;
            g.spirit += 1;
            return "+1 сила, +1 дух (память тела)";
        }
    },
    {
        id: "rebirth_old_stash",
        text: "Во сне вы увидели место, где в прошлой жизни спрятали запасы. Проснувшись, вы точно знаете, куда идти.",
        type: "reward",
        condition: (g) => {
            if (g.prestige.totalRebirths < 2 || g.flags.rebirth_old_stash) return false;
            if (g.realmIndex < 3) return false;
            return g.prestige.lastLifeResources != null;
        },
        effect: (g) => {
            g.flags.rebirth_old_stash = true;
            const res = g.prestige.lastLifeResources;
            if (!res) return "В тайнике остался только отпечаток сундука на земле.";

            const rebirths = g.prestige.totalRebirths;
            // 5% базово, +2% за каждое перерождение, макс 25%
            const pct = Math.min(0.25, 0.05 + (rebirths - 1) * 0.02);

            // Выбрать случайный ресурс, в котором что-то было
            const available = [];
            if (res.stones > 10) available.push("stones");
            if (res.pills > 1) available.push("pills");
            if (res.essence > 10) available.push("essence");
            if (res.dust > 5) available.push("dust");
            if (available.length === 0) return "Крышка рассыпается в пальцах. Из припасов ничего не уцелело.";

            const pick = available[Math.floor(Math.random() * available.length)];
            const props = { stones: "stones", pills: "pills", essence: "daoEssence", dust: "artifactDust" };

            const amount = Math.max(1, Math.floor((res[pick] || 0) * pct));
            g[props[pick]] += amount;
            const amountText = formatCountedReward(amount, pick);
            return `${amountText} (${Math.round(pct * 100)}% из тайника прошлой жизни)`;
        }
    },
    // --- 3+ перерождения ---
    {
        id: "rebirth_karmic_debt",
        text: "Дух в потёртом плаще разворачивает долговую расписку. «Умереть ты успел, а расплатиться забыл. Камни есть? Если нет, возьму ци».",
        type: "danger",
        condition: (g) => g.prestige.totalRebirths >= 3 && !g.flags.rebirth_karmic_debt && g.realmIndex >= 4,
        effect: (g) => {
            g.flags.rebirth_karmic_debt = true;
            const cost = 20 + g.prestige.totalRebirths * 5;
            if (g.stones >= cost) {
                g.stones -= cost;
                const essReward = Math.floor(cost * 1.5);
                g.daoEssence += essReward;
                return `Дух рвёт долговую расписку. Пепел на ладони густеет, обращаясь в эссенцию. ${formatCountedReward(-cost, "stones")}, +${essReward} эссенции`;
            } else {
                const qiLoss = Math.floor(g.qi * 0.15);
                g.qi -= qiLoss;
                return qiLoss > 0 ? `Расписка истлела вместе с частью вашей ци. −${qiLoss} ци` : "Дух оглядел пустой кошель и с досадой скомкал расписку.";
            }
        }
    },
    {
        id: "rebirth_familiar_enemy",
        text: "Незнакомый культиватор обнажает меч. Вы знаете, что он начнёт с выпада в плечо. Даже помните, как он при этом морщит нос.",
        type: "danger",
        condition: (g) => g.prestige.totalRebirths >= 3 && !g.flags.rebirth_familiar_enemy && g.realmIndex >= 5,
        effect: (g) => {
            g.flags.rebirth_familiar_enemy = true;
            const power = g.getCombatPower();
            const needed = 10 + g.realmIndex * 8;
            if (power >= needed) {
                g.strength += 1;
                g.luck += 1;
                return "Вы отбили удар прежде, чем узнали приём. Соперник опустил меч. «Так вот у кого я этому научился». +1 сила, +1 удача";
            } else {
                g.qi -= Math.floor(g.qi * 0.20);
                return "Вы подставили клинок под знакомый выпад. А вот второго удара в вашей памяти не было. −20% от текущего запаса ци.";
            }
        }
    },
    // --- 5+ перерождений: шанс технику найти ---
    {
        id: "rebirth_dao_echo",
        text: "Во время медитации вы слышите собственный голос. «Повтори за мной. Если и на этот раз забудешь, придётся начинать сначала».",
        type: "reward",
        condition: (g) => g.prestige.totalRebirths >= 5 && !g.flags.rebirth_dao_echo && g.realmIndex >= 6,
        effect: (g) => {
            g.flags.rebirth_dao_echo = true;
            const results = [];

            // Свиток Дао
            const scrolls = g.addDaoScroll(1);
            if (scrolls > 0) results.push(formatCountedReward(scrolls, "scrolls") + " Воли Дао");

            // Шанс на технику (до epic включительно)
            const maxTiers = ["common", "uncommon", "rare", "epic"];
            const unlearned = g.getRewardTechniquePool(maxTiers);
            if (unlearned.length > 0 && Math.random() < 0.50) {
                const tech = unlearned[Math.floor(Math.random() * unlearned.length)];
                g.learnTechnique(tech.id);
                results.push(`техника: ${tech.name}`);
            }

            return results.length > 0 ? results.join(", ") + " (эхо Древнего Дао)" : "Голос умолкает на полуслове.";
        }
    },
    // --- 7+ перерождений: тайник побольше + техника ---
    {
        id: "rebirth_master",
        text: "Отшельник следит за тем, как вы сворачиваете карту. «Опять загибаешь уголок. Сколько жизней прошло, а привычка осталась». Он достаёт из рукава потёртый футляр.",
        type: "reward",
        condition: (g) => g.prestige.totalRebirths >= 7 && !g.flags.rebirth_master && g.realmIndex >= 8,
        effect: (g) => {
            g.flags.rebirth_master = true;
            const results = [];

            // Свиток Дао
            const scrolls = g.addDaoScroll(2);
            if (scrolls > 0) results.push(formatCountedReward(scrolls, "scrolls") + " Воли Дао");

            // Техника (гарантированная, до epic)
            const maxTiers = ["common", "uncommon", "rare", "epic"];
            const unlearned = g.getRewardTechniquePool(maxTiers);
            if (unlearned.length > 0) {
                const tech = unlearned[Math.floor(Math.random() * unlearned.length)];
                g.learnTechnique(tech.id);
                results.push(`техника: ${tech.name}`);
            }

            // Тайник из прошлой жизни (15% ресурсов)
            const res = g.prestige.lastLifeResources;
            if (res) {
                const pct = 0.15;
                if (res.stones > 0) {
                    const amt = Math.floor(res.stones * pct);
                    if (amt > 0) { g.stones += amt; results.push(formatCountedReward(amt, "stones")); }
                }
                if (res.essence > 0) {
                    const amt = Math.floor(res.essence * pct);
                    if (amt > 0) { g.daoEssence += amt; results.push(`+${amt} эссенции`); }
                }
            }

            return results.length ? "«Теперь моя очередь тебя учить». " + results.join(", ") : "Футляр пуст. Старик смеётся. «Значит, я уже отдал тебе всё, что знал».";
        }
    },
    // --- 10+ перерождений: 2 техники + большой тайник ---
    {
        id: "rebirth_forgotten",
        text: "На стене пещеры тесно от записей. Менялся почерк, менялись имена. В конце каждой строки кисть оставляла один и тот же крючок. Вы обмакнули кисть в тушь и дописали ещё одну строку.",
        type: "reward",
        condition: (g) => g.prestige.totalRebirths >= 10 && !g.flags.rebirth_forgotten && g.realmIndex >= 9,
        effect: (g) => {
            g.flags.rebirth_forgotten = true;
            const results = [];

            // 2 техники (до epic)
            const maxTiers = ["common", "uncommon", "rare", "epic"];
            const unlearned = g.getRewardTechniquePool(maxTiers);
            for (let i = 0; i < 2 && unlearned.length > 0; i++) {
                const idx = Math.floor(Math.random() * unlearned.length);
                const tech = unlearned.splice(idx, 1)[0];
                g.learnTechnique(tech.id);
                results.push(`техника: ${tech.name}`);
            }

            // Свитки
            const scrolls = g.addDaoScroll(2);
            if (scrolls > 0) results.push(formatCountedReward(scrolls, "scrolls") + " Воли Дао");

            // Тайник 20% ресурсов
            const res = g.prestige.lastLifeResources;
            if (res) {
                const pct = 0.20;
                for (const [key, prop] of [["stones", "stones"], ["pills", "pills"], ["essence", "daoEssence"], ["dust", "artifactDust"]]) {
                    const amt = Math.floor((res[key] || 0) * pct);
                    if (amt > 0) {
                        g[prop] += amt;
                        results.push(formatCountedReward(amt, key));
                    }
                }
            }

            return results.length ? "За каменной плитой нашлось наследство прежних жизней. " + results.join(", ") : "Вы оставили кисть следующему путнику. Вдруг ещё пригодится.";
        }
    }
];
EVENTS.push(...REBIRTH_EVENTS);
