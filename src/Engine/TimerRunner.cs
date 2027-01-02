using System.Diagnostics;
using QuestViva.Engine.Scripts;

namespace QuestViva.Engine;

internal class TimerRunner
{
    private readonly WorldModel _worldModel;
    private Element? _gameElement;

    public TimerRunner(WorldModel worldModel, bool initialise)
    {
        _worldModel = worldModel;
        if (initialise)
        {
            // When a game begins, set initial triggers. We don't need to do this when loading
            // a saved game.
            foreach (var timer in EnabledTimers)
            {
                timer.Fields[FieldDefinitions.Trigger] = timer.Fields[FieldDefinitions.Interval];
            }
        }
    }

    private IEnumerable<Element> EnabledTimers =>
        _worldModel.Elements.GetElements(ElementType.Timer).Where(t => t.Fields[FieldDefinitions.Enabled]);

    private IEnumerable<Element> DisabledTimers =>
        _worldModel.Elements.GetElements(ElementType.Timer).Where(t => !t.Fields[FieldDefinitions.Enabled]);

    private Element GameElement
    {
        get
        {
            if (_gameElement == null)
            {
                _gameElement = _worldModel.Elements.Get("game");
            }

            return _gameElement;
        }
    }

    private int TimeElapsed
    {
        get => GameElement.Fields[FieldDefinitions.TimeElapsed];
        set => GameElement.Fields[FieldDefinitions.TimeElapsed] = value;
    }

    public void IncrementTime(int elapsedTime)
    {
        TimeElapsed += elapsedTime;

        foreach (var timer in DisabledTimers)
        {
            // Disabled timers get their triggers pushed into the future, so they will run if they become enabled.
            if (timer.Fields[FieldDefinitions.Trigger] < TimeElapsed)
            {
                timer.Fields[FieldDefinitions.Trigger] = TimeElapsed + timer.Fields[FieldDefinitions.Interval];
            }
            else
            {
                timer.Fields[FieldDefinitions.Trigger] += elapsedTime;
            }
        }
    }

    public IDictionary<Element, IScript> TickAndGetScripts(int elapsedTime)
    {
        Debug.Print("Time: {0}", TimeElapsed);
        if (elapsedTime > 0)
        {
            IncrementTime(elapsedTime);
        }

        var scripts = new Dictionary<Element, IScript>();

        foreach (var timer in EnabledTimers)
        {
            Debug.Print("{0}: Next trigger at {1}", timer.Name, timer.Fields[FieldDefinitions.Trigger]);
            if (TimeElapsed >= timer.Fields[FieldDefinitions.Trigger])
            {
                Debug.Print("     - TRIGGER");
                scripts.Add(timer, timer.Fields[FieldDefinitions.Script]!);
                timer.Fields[FieldDefinitions.Trigger] = NextTrigger(timer);
            }
        }

        return scripts;
    }

    // The first trigger after the current time, keeping to the timer's interval. A timer that
    // fell behind (a long gap between ticks) runs once and catches up, rather than running on
    // every tick until it has made up the lost intervals.
    private int NextTrigger(Element timer)
    {
        int interval = timer.Fields[FieldDefinitions.Interval];
        if (interval < 1)
        {
            interval = 1;
        }

        int trigger = timer.Fields[FieldDefinitions.Trigger] + interval;
        if (trigger <= TimeElapsed)
        {
            trigger += ((TimeElapsed - trigger) / interval + 1) * interval;
        }

        return trigger;
    }

    public int GetTimeUntilNextTimerRuns()
    {
        var nextTrigger = TimeElapsed + 60;
        var enabledTimerExists = false;

        foreach (var timer in EnabledTimers)
        {
            enabledTimerExists = true;
            if (timer.Fields[FieldDefinitions.Trigger] < nextTrigger)
            {
                nextTrigger = timer.Fields[FieldDefinitions.Trigger];
            }
        }

        if (!enabledTimerExists)
        {
            return 0;
        }

        // 0 tells the host there's no timer to wait for, so a timer that's due now asks for the
        // next tick rather than stopping the clock.
        return Math.Max(1, nextTrigger - TimeElapsed);
    }
}