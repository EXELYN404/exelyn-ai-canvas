import {useMemo} from "react";
import {
  Audio,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import {clamp} from "../theme";

type KeyClicksProps = {
  frames: number[];
  volume?: number;
};

export const KeyClicks = ({frames, volume = 0.12}: KeyClicksProps) => (
  <>
    {frames.map((frame, index) => (
      <Sequence key={`${frame}-${index}`} from={frame} durationInFrames={6}>
        <Audio src={staticFile("sfx/key.wav")} volume={volume} />
      </Sequence>
    ))}
  </>
);

type TypingTextProps = {
  text: string;
  start: number;
  end: number;
  style?: React.CSSProperties;
  caret?: boolean;
  sound?: boolean;
  soundVolume?: number;
};

export const TypingText = ({
  text,
  start,
  end,
  style,
  caret = true,
  sound = true,
  soundVolume = 0.12,
}: TypingTextProps) => {
  const frame = useCurrentFrame();
  const progress = interpolate(frame, [start, end], [0, text.length], clamp);
  const shown = Math.floor(progress);
  const frames = useMemo(
    () =>
      Array.from({length: text.length}, (_, index) =>
        Math.round(start + ((index + 0.5) / text.length) * (end - start)),
      ),
    [text.length, start, end],
  );
  const blink = Math.floor(frame / 18) % 2 === 0;

  return (
    <>
      <span style={style}>
        {text.slice(0, shown)}
        {caret && shown < text.length ? (
          <span
            style={{
              display: "inline-block",
              width: 2,
              height: "1em",
              marginLeft: 1,
              verticalAlign: "-2px",
              background: "currentColor",
              opacity: blink ? 0.9 : 0.18,
            }}
          />
        ) : null}
      </span>
      {sound ? <KeyClicks frames={frames} volume={soundVolume} /> : null}
    </>
  );
};
