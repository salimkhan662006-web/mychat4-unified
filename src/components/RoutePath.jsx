// IM-5b: the files of a route in order, with the line under each step. onOpenFile makes the names tappable.
import { stepText } from "../routeKinds";

export default function RoutePath({ route, onOpenFile }) {
  return (
    <ol className="bx-route-path">
      {route.files.map((f, i) => (
        <li key={f.id}>
          {onOpenFile ? (
            <button type="button" className="bx-route-file" onClick={() => onOpenFile(f.id)}>{f.filename}</button>
          ) : (
            <span className="bx-route-file">{f.filename}</span>
          )}
          {i < route.steps.length && (
            <span className={`bx-route-step ${route.steps[i] ? "" : "gone"}`}>{stepText(route.steps[i])}</span>
          )}
        </li>
      ))}
    </ol>
  );
}
