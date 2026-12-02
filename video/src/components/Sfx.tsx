import {Audio, Sequence, staticFile} from "remotion";

type HitProps = {
  at: number;
  src: string;
  volume: number;
  duration: number;
};

const Hit = ({at, src, volume, duration}: HitProps) => (
  <Sequence from={at} durationInFrames={duration}>
    <Audio src={staticFile(src)} volume={volume} />
  </Sequence>
);

export const Sfx = () => (
  <>
    <Hit at={18} src="sfx/chime.wav" volume={0.18} duration={110} />
    <Hit at={282} src="sfx/whoosh.wav" volume={0.34} duration={70} />
    <Hit at={646} src="sfx/click.wav" volume={0.3} duration={14} />
    <Hit at={728} src="sfx/click.wav" volume={0.3} duration={14} />
    <Hit at={1140} src="sfx/whoosh.wav" volume={0.22} duration={60} />
    <Hit at={1278} src="sfx/click.wav" volume={0.3} duration={14} />
    <Hit at={1600} src="sfx/click.wav" volume={0.3} duration={14} />
    <Hit at={1860} src="sfx/whoosh.wav" volume={0.26} duration={70} />
    <Hit at={2378} src="sfx/chime.wav" volume={0.2} duration={110} />
    <Hit at={2402} src="sfx/whoosh.wav" volume={0.2} duration={60} />
    <Hit at={2500} src="sfx/click.wav" volume={0.22} duration={14} />
    <Hit at={2920} src="sfx/whoosh.wav" volume={0.3} duration={70} />
    <Hit at={3180} src="sfx/chime.wav" volume={0.16} duration={90} />
  </>
);
