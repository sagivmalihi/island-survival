namespace Island
{
    // Target 60 by default. On a slower device, look for sustained missed frames
    // over two windows. Never bounce between frame rates during an encounter.
    public sealed class FramePacing
    {
        public int Target { get; private set; } = 60;
        float seconds;
        int frames, slowWindows;

        public void Reset()
        {
            seconds = frames = slowWindows = 0;
            Target = 60;
        }

        public void Observe(float frameSeconds)
        {
            if (Target == 30 || frameSeconds <= 0 || frameSeconds > .2f)
                return;
            seconds += frameSeconds;
            frames++;
            if (seconds < 4)
                return;
            slowWindows = frames < 46 * seconds ? slowWindows + 1 : 0;
            if (slowWindows >= 2)
                Target = 30;
            seconds = frames = 0;
        }
    }
}
