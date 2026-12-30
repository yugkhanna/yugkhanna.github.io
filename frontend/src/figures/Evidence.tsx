import styles from "./Figure.module.css";

const SHOTS = [
  {
    file: "blog-own.webp",
    title: "Every post opens its own surface",
    alt: "The blog page with seventeen posts. Where the plate of post 17, the newest, should be, there is an empty white box with a broken picture icon.",
  },
  {
    file: "blog-shared.webp",
    title: "Every post shares one",
    alt: "The same page. Post 17 now has its plate, a small maze with an agent's blue trail through it.",
  },
];

/** Screenshots taken by experiments/webgl-limit. */
export default function Evidence() {
  return (
    <div className={styles.shots}>
      {SHOTS.map(({ file, title, alt }) => (
        <div key={file}>
          <p>{title}</p>
          <img src={`/blog/${file}`} alt={alt} width={1200} height={560} />
        </div>
      ))}
    </div>
  );
}
