const sections = [
  'Tableau de bord',
  'Dossiers conducteurs',
  'Utilisateurs',
  'Trajets et réservations',
  'Signalements',
  'Paramètres',
  "Journal d'audit",
];

export default function Home() {
  return (
    <main style={{ padding: 32 }}>
      <h1>Back-office Covoiturage Bénin</h1>
      <p>Squelette du back-office. Sections prévues :</p>
      <ul>
        {sections.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
    </main>
  );
}
