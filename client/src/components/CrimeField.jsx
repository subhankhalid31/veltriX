import useCrimes from "../hooks/useCrimes";

export default function CrimeField({ value, onChange, label = "Type of crime", required = true, id = "crime-catalog" }) {
  const crimes = useCrimes();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="input"
        list={`${id}-list`}
        placeholder="e.g. Theft, Burglary, Fraud…"
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <datalist id={`${id}-list`}>
        {crimes.map((c) => (
          <option key={c.id} value={c.name} />
        ))}
      </datalist>
      <span className="hint">Start typing to see existing crime types, or enter a new one.</span>
    </div>
  );
}
