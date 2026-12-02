import { useTableDark, toggleBtn, toggleTrack, toggleKnob } from './theme';

export default function ThemeToggle() {
  const { dark, toggle } = useTableDark();
  return (
    <button onClick={toggle} title="Mode tabel gelap / terang" className={toggleBtn}>
      <span className={toggleTrack(dark)}><span className={toggleKnob(dark)} /></span>
      {dark ? 'DARK' : 'LIGHT'}
    </button>
  );
}