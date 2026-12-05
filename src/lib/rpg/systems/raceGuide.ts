// Short, original prompts for choosing a race from each core book.
export const raceGuides: Record<
  "dnd5e" | "tormenta20",
  { source: string; races: { name: string; tip: string; starterRaces?: string[] }[] }
> = {
  dnd5e: {
    source: "https://www.dndbeyond.com/sources/dnd/basic-rules-2014/races",
    races: [
      {
        name: "Anão",
        tip: "Compare anão da colina e anão da montanha para escolher entre resistência e treinamento.",
        starterRaces: ["Anão da colina"],
      },
      {
        name: "Draconato",
        tip: "Escolha uma ancestralidade dracônica. Ela define o tipo de dano do sopro e da resistência.",
      },
      {
        name: "Elfo",
        tip: "Compare alto elfo, elfo da floresta e drow pelo que oferecem para magia, exploração e combate.",
      },
      {
        name: "Gnomo",
        tip: "Compare gnomo da floresta e gnomo das rochas para um personagem voltado a investigação, exploração ou invenções.",
      },
      {
        name: "Halfling",
        tip: "Compare halfling pés-leves e halfling robusto para uma abordagem mais discreta ou resistente.",
        starterRaces: ["Halfling pés-leves"],
      },
      {
        name: "Humano",
        tip: "Uma escolha flexível. Confira com o mestre se a mesa usa a opção variante.",
        starterRaces: ["Humano"],
      },
      {
        name: "Meio-elfo",
        tip: "Boa opção para explorar diferentes perícias e habilidades sociais.",
      },
      {
        name: "Meio-orc",
        tip: "Considere esta opção se quiser priorizar resistência e combate próximo.",
        starterRaces: ["Meio-orc"],
      },
      {
        name: "Tiefling",
        tip: "Se quiser magia racial, confira quais efeitos estão disponíveis no nível inicial.",
      },
    ],
  },
  tormenta20: {
    source:
      "https://jamboeditora.com.br/wp-content/uploads/2024/12/Tormenta20-Edicao-Jogo-do-Ano-v1.3.pdf#page=24",
    races: [
      {
        name: "Anão",
        tip: "Considere para uma linha de frente resistente. Confira os efeitos da raça sobre atributos e PV.",
        starterRaces: ["Anão"],
      },
      {
        name: "Dahllan",
        tip: "Considere se quiser uma ligação com a natureza. Confira os efeitos raciais disponíveis no nível inicial.",
      },
      {
        name: "Elfo",
        tip: "Se a ideia envolve magia, compare seus recursos iniciais e o custo das magias escolhidas.",
      },
      {
        name: "Goblin",
        tip: "Considere para exploração e improviso. Confira como os traços afetam deslocamento e perícias.",
      },
      {
        name: "Golem",
        tip: "Combine a origem da sua criação com a história. Confira as regras de recuperação antes de jogar.",
      },
      {
        name: "Humano",
        tip: "Escolha a raça se quiser distribuir seus ajustes de atributos conforme o papel no grupo.",
        starterRaces: ["Humano"],
      },
      {
        name: "Hynne",
        tip: "Uma opção para um aventureiro pequeno. Confira o que o tamanho muda no equipamento e no combate.",
      },
      {
        name: "Kliren",
        tip: "Experimente um conceito ligado a ofícios ou invenções. Confira as opções de perícia da raça.",
      },
      {
        name: "Lefou",
        tip: "Pense em como a influência da Tormenta aparece na história e confira as escolhas raciais no livro.",
      },
      {
        name: "Medusa",
        tip: "Confira o alcance e as condições dos efeitos raciais antes de planejar como usá-los em combate.",
      },
      {
        name: "Minotauro",
        tip: "Se quiser lutar de perto, compare as opções da classe com seu ataque natural.",
        starterRaces: ["Minotauro"],
      },
      {
        name: "Osteon",
        tip: "Combine com o grupo como serão a cura e a recuperação do personagem.",
      },
      {
        name: "Qareen",
        tip: "Considere um papel de suporte e confira como seus efeitos raciais interagem com os pedidos dos aliados.",
      },
      {
        name: "Sereia/tritão",
        tip: "Se a campanha alterna terra e água, confira deslocamento e recuperação em cada ambiente.",
      },
      {
        name: "Sílfide",
        tip: "Confira as restrições de tamanho e voo antes de escolher equipamento.",
      },
      {
        name: "Suraggel",
        tip: "Compare as opções de herança e seus efeitos antes de escolher a classe.",
      },
      {
        name: "Trog",
        tip: "Se quiser lutar de perto, confira o ataque natural e as condições dos efeitos raciais.",
      },
    ],
  },
};
