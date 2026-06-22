const PROGRAMS = {
  polyvalent: {
    label: 'Infirmier polyvalent',
    level: 'Technicien spécialisé',
    duration: 3,
    years: {
      1: [
        { code: 'P1-00', name: 'Préparation aux études et conférences de méthodes', coefficient: 2, order: 0 },
        { code: 'P1-01', name: 'Introduction aux sciences infirmières', coefficient: 3, order: 1 },
        { code: 'P1-02', name: 'Sciences sociales et humaines', coefficient: 3, order: 2 },
        { code: 'P1-03', name: 'Gestion et droit', coefficient: 2, order: 3 },
        { code: 'P1-04', name: 'Sciences biologiques', coefficient: 3, order: 4 },
        { code: 'P1-05', name: 'Pathologie et soins infirmiers', coefficient: 3, order: 5 },
        { code: 'P1-07', name: "Infrastructure sanitaire et programmes d'activités sanitaires", coefficient: 2, order: 6 },
        { code: 'P1-08', name: 'Initiations aux travaux de recherche', coefficient: 2, order: 7 },
        { code: 'P1-09', name: 'Terminologie', coefficient: 2, order: 8 },
        { code: 'P1-10', name: 'Stage', coefficient: 5, order: 9 }
      ],
      2: [
        { code: 'P2-03', name: 'Gestion et droit', coefficient: 3, order: 0 },
        { code: 'P2-04', name: 'Sciences biologiques', coefficient: 3, order: 1 },
        { code: 'P2-05', name: 'Pathologie et soins infirmiers', coefficient: 3, order: 2 },
        { code: 'P2-06', name: 'Épidémiologie et maladies transmissibles', coefficient: 3, order: 3 },
        { code: 'P2-07', name: "Infrastructure sanitaire et programmes d'activités sanitaires", coefficient: 2, order: 4 },
        { code: 'P2-08', name: 'Initiations aux travaux de recherche', coefficient: 2, order: 5 },
        { code: 'P2-10', name: 'Stage', coefficient: 5, order: 6 }
      ],
      3: [
        { code: 'P3-03', name: 'Gestion et droit', coefficient: 3, order: 0 },
        { code: 'P3-05', name: 'Pathologie et soins infirmiers', coefficient: 3, order: 1 },
        { code: 'P3-07', name: "Infrastructure sanitaire et programmes d'activités sanitaires", coefficient: 2, order: 2 },
        { code: 'P3-08', name: 'Initiations aux travaux de recherche', coefficient: 2, order: 3 },
        { code: 'P3-10', name: 'Stage', coefficient: 5, order: 4 }
      ]
    }
  },
  auxiliaire: {
    label: 'Infirmier auxiliaire',
    level: 'Technicien',
    duration: 2,
    years: {
      1: [
        { code: 'A1-01', name: 'Préparation aux études et méthodologie de travail', coefficient: 2, order: 0 },
        { code: 'A1-02', name: "L'infirmier auxiliaire et l'environnement professionnel", coefficient: 1, order: 1 },
        { code: 'A1-03', name: 'Éléments de psycho-sociologie et de communication', coefficient: 2, order: 2 },
        { code: 'A1-04', name: 'Éléments scientifiques de base', coefficient: 3, order: 3 },
        { code: 'A1-05', name: 'Soins de base', coefficient: 3, order: 4 },
        { code: 'A1-06', name: 'Principales affections médico-chirurgicales', coefficient: 3, order: 5 },
        { code: 'A1-07', name: "Hygiène individuelle et de l'environnement", coefficient: 3, order: 6 },
        { code: 'A1-09', name: "Infrastructure et programmes d'activités sanitaires", coefficient: 2, order: 7 },
        { code: 'A1-11', name: 'Stage', coefficient: 5, order: 8 }
      ],
      2: [
        { code: 'A2-06', name: 'Principales affections médico-chirurgicales', coefficient: 3, order: 0 },
        { code: 'A2-07', name: "Hygiène individuelle et de l'environnement", coefficient: 3, order: 1 },
        { code: 'A2-08', name: 'Maladies transmissibles et prophylaxie', coefficient: 3, order: 2 },
        { code: 'A2-09', name: "Infrastructure et programmes d'activités sanitaires", coefficient: 2, order: 3 },
        { code: 'A2-10', name: 'Éléments de droit et de gestion', coefficient: 1, order: 4 },
        { code: 'A2-11', name: 'Stage', coefficient: 5, order: 5 }
      ]
    }
  },
  aide_soignant: {
    label: 'Aide-soignant',
    level: 'Qualification',
    duration: 1,
    years: {
      1: [
        { code: 'S1-01', name: "Introduction aux soins d'hygiène et du confort du malade", coefficient: 3, order: 0 },
        { code: 'S1-02', name: 'Éléments de sciences biologiques', coefficient: 2, order: 1 },
        { code: 'S1-03', name: 'Hygiène', coefficient: 3, order: 2 },
        { code: 'S1-04', name: 'Relations et communication', coefficient: 2, order: 3 },
        { code: 'S1-05', name: 'Éléments de sociologie-psychologie', coefficient: 2, order: 4 },
        { code: 'S1-06', name: 'Santé publique', coefficient: 1, order: 5 },
        { code: 'S1-07', name: 'Droit et législation', coefficient: 1, order: 6 },
        { code: 'S1-08', name: 'Éléments de pharmacologie', coefficient: 2, order: 7 },
        { code: 'S1-09', name: 'Hygiène et confort du malade', coefficient: 3, order: 8 },
        { code: 'S1-10', name: "Soins d'hygiène et du confort du malade en médecine et aux urgences", coefficient: 3, order: 9 },
        { code: 'S1-11', name: "Soins d'hygiène et du confort du malade en chirurgie et en réanimation", coefficient: 3, order: 10 },
        { code: 'S1-12', name: "Soins d'hygiène et du confort en pédiatrie", coefficient: 3, order: 11 },
        { code: 'S1-13', name: "Soins d'hygiène et du confort en psychiatrie", coefficient: 3, order: 12 },
        { code: 'S1-14', name: "Soins d'hygiène et du confort en gynéco-obstétrique", coefficient: 3, order: 13 },
        { code: 'S1-15', name: "Soins d'hygiène et du confort en gériatrie et soins palliatifs", coefficient: 3, order: 14 },
        { code: 'S1-16', name: 'Stage', coefficient: 5, order: 15 }
      ]
    }
  }
};

module.exports = { PROGRAMS };
