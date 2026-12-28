import { useState } from "react";
export default function Voices({ id, max, voice, setVoice, notify }) {
  const key = "gc.voices." + id;
  const [list, setList] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || "[]").filter(
        (x) => typeof x === "string",
      );
    } catch {
      return [];
    }
  });
  function update(values) {
    try {
      localStorage.setItem(key, JSON.stringify(values));
      setList(values);
    } catch {
      notify("Cannot save to this browser.");
    }
  }
  return (
    <div className="trial">
      <label>
        Brand voice · {Math.min(list.length, max)} / {max} on this device
        <input
          value={voice}
          maxLength={180}
          onChange={(e) => setVoice(e.target.value)}
          placeholder="e.g. Calm and concise. No emojis. Use short sentences."
        />
      </label>
      <div className="row actions">
        <button
          type="button"
          disabled={
            !voice.trim() || list.includes(voice.trim()) || list.length >= max
          }
          onClick={() => update([...list, voice.trim()])}
        >
          Save voice
        </button>
        {list.includes(voice) && (
          <button
            type="button"
            onClick={() => {
              update(list.filter((x) => x !== voice));
              setVoice("");
            }}
          >
            Remove
          </button>
        )}
      </div>
      <select
        aria-label="Saved brand voices"
        value={list.includes(voice) ? voice : ""}
        onChange={(e) => setVoice(e.target.value)}
      >
        <option value="">Select a saved voice</option>
        {list.slice(0, max).map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </div>
  );
}
