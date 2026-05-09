import { useEffect, useMemo, useState } from "react";
import { cameraPreset } from "./config";
import { pageCopy } from "./content";
import { Scene } from "./components/Scene";

const hairModes = [
  {
    id: "all-out",
    label: "All out",
  },
  {
    id: "two-cowlicks",
    label: "Two cowlicks",
  },
  {
    id: "part",
    label: "Center part",
  },
  {
    id: "one-cowlick",
    label: "One cowlick",
  },
];
const defaultHairMode = hairModes[0].id;

function getInitialHairMode() {
  if (typeof window === "undefined") {
    return defaultHairMode;
  }

  const requestedMode = new URLSearchParams(window.location.search).get("hair");
  if (requestedMode === "cowlick") {
    return "two-cowlicks";
  }

  return hairModes.some((mode) => mode.id === requestedMode)
    ? requestedMode
    : defaultHairMode;
}

function canUseWebGL() {
  if (typeof window === "undefined") {
    return true;
  }

  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl") || canvas.getContext("experimental-webgl"),
    );
  } catch {
    return false;
  }
}

export default function App() {
  const [resetSignal, setResetSignal] = useState(0);
  const [webglReady, setWebglReady] = useState(true);
  const [hairMode, setHairMode] = useState(getInitialHairMode);

  useEffect(() => {
    setWebglReady(canUseWebGL());
  }, []);

  const viewerCopy = useMemo(() => pageCopy.viewer, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.history.replaceState({}, "", window.location.pathname);
  }, []);

  const handleReset = () => {
    setResetSignal((value) => value + 1);
  };

  return (
    <main className="page-shell">
      <div className="page-atmosphere" />
      <section className="hero-grid">
        <header className="story-panel">
          <h1>
            <span className="title-line">grendel&apos;s</span>
            <span className="title-line">cowlick</span>
          </h1>
          <p className="intro">{pageCopy.intro}</p>

          <div className="controls-card">
            <div className="controls-heading top">
              <span>{viewerCopy.title}</span>
              <button className="reset-button" onClick={handleReset} type="button">
                Reset view
              </button>
            </div>
            <div className="hair-mode-group" aria-label="Hair state">
              {hairModes.map((mode) => (
                <button
                  aria-pressed={hairMode === mode.id}
                  className="hair-mode-button"
                  key={mode.id}
                  onClick={() => setHairMode(mode.id)}
                  type="button"
                >
                  <span>{mode.label}</span>
                </button>
              ))}
            </div>
          </div>
        </header>

        <section className="scene-panel">
          <div className="scene-frame">
            {webglReady ? (
              <Scene
                cameraPreset={cameraPreset}
                hairMode={hairMode}
                resetSignal={resetSignal}
              />
            ) : (
              <div className="fallback-card">
                <div className="fallback-copy">
                  <h2>WebGL unavailable</h2>
                  <p>{pageCopy.fallback}</p>
                </div>
              </div>
            )}
          </div>
        </section>
      </section>

      <section className="note-panel">
        <div className="note-card">
          <h2>{pageCopy.noteTitle}</h2>
          {pageCopy.artistNote.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      </section>
    </main>
  );
}
