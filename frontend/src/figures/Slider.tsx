import styles from "./Figure.module.css";

interface Props {
  label: string;
  value: number;
  min?: number;
  max: number;
  step?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export function Slider({ label, value, min = 0, onChange, ...input }: Props) {
  return (
    <label className={styles.slider}>
      <span>{label}</span>
      <input
        type="range"
        min={min}
        value={value}
        onChange={(event) => {
          onChange(event.target.valueAsNumber);
        }}
        {...input}
      />
      <span aria-hidden="true">{value}</span>
    </label>
  );
}
