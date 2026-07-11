import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-32 text-center">
      <div className="font-mono text-6xl font-bold text-accent">404</div>
      <p className="label mt-4">This route does not exist</p>
      <Link to="/" className="btn btn-ghost mt-6">
        Back Home
      </Link>
    </div>
  );
}
