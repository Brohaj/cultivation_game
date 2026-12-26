// Разовая встреча только с уже нанятым учеником.
EVENTS.push(
    {
        id: "disciple_help_in_courtyard",
        text: "После дождя связки трав у склада секты отяжелели. Вы берётесь за один конец каната и показываете, как поднимать груз на выдохе, в такт друг другу.",
        type: "reward",
        condition: g => g.canTriggerDiscipleHelpEvent(),
        effect: g => g.triggerDiscipleHelpEvent(),
    }
);
