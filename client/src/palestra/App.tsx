import Editor from "./Editor";
import Library from "./Library";
import { Presenter, Show } from "./Present";
import { useRoute } from "./router";

export default function App() {
  const route = useRoute();
  switch (route.name) {
    case "edit":
      return <Editor key={route.id} id={route.id} start={route.n} />;
    case "show":
      return <Show key={route.id} id={route.id} start={route.n} />;
    case "presenter":
      return <Presenter key={route.id} id={route.id} start={route.n} />;
    default:
      return <Library />;
  }
}
