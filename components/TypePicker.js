import { latin, korean, pairing } from "../lib/typefaces.mjs";
export default function TypePicker({ value, onChange }) {
  const { en, key } = pairing(value);
  return (
    <details className="typePicker">
      <summary>
        Fonts · {latin[en][0]} / {korean[key]}
      </summary>
      <div className="typeGrid">
        {Object.entries(latin).map(([id, [name, style]]) => (
          <button
            type="button"
            key={id}
            aria-label={name}
            aria-pressed={en === id}
            onClick={() => onChange({ ...value, en: id })}
          >
            <span style={{ fontFamily: "gc-" + id + ",P" }}>New Season</span>
            <small>
              {name} · {style}
            </small>
          </button>
        ))}
      </div>
      <label>
        Korean font
        <select
          value={value.ko}
          onChange={(e) => onChange({ ...value, ko: e.target.value })}
        >
          <option value="auto">Auto · {korean[latin[en][2]]}</option>
          {Object.entries(korean).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <div className="typeSample" style={{ fontFamily: "gc-" + key + ",P" }}>
        오늘의 작은 즐거움
      </div>
    </details>
  );
}
