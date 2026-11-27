import Link from "next/link";
import { APP_NAME } from "@/lib/config";

export default function Home() {
  return (
    <main className="landing">
      <p className="logo big">{APP_NAME}</p>
      <h1>Las promos te encuentran cuando estás comprando</h1>
      <p className="lead">
        Cuando llevas unos minutos en un centro comercial o almacén aliado, te mostramos las promociones de ese lugar. Ganas
        puntos que valen pesos y los usas ahí mismo.
      </p>
      <div className="landing-actions">
        <Link className="btn" href="/app">
          Abrir la app
        </Link>
        <Link className="btn outline" href="/panel">
          Soy una marca
        </Link>
      </div>
      <p className="note">Versión de prueba. Los almacenes, marcas y precios de la demo son de ejemplo.</p>
    </main>
  );
}
