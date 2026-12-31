import { redirect } from "next/navigation";

// La sección se llamaba "cositas": se mantiene para no romper links viejos.
export default function CositasPage() {
  redirect("/recomendaciones");
}
