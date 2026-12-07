import type { ConteudoEducativo } from "@/domain/types";
import { normalizeText } from "@/domain/format";

/**
 * Conteúdo educativo e imagens das espécies (plano, seção 2 e A2.5).
 * A API não guarda estes textos: eles são chaveados pelo nome popular normalizado
 * (sem acentos e em minúsculas). Espécie nova sem entrada usa o conteúdo padrão.
 */

export interface ConteudoEspecie {
  imagemUrl: string;
  conteudoEducativo: ConteudoEducativo;
}

export const IMAGEM_ESPECIE_PADRAO = "/images/horta-canteiros.jpg";

export const CONTEUDO_ESPECIE_PADRAO: ConteudoEducativo = {
  resumo: "Espécie adaptada ao cultivo agroecológico comunitário.",
  preparoSolo: "Canteiro fértil com composto orgânico curtido.",
  dicasRega: "Irrigar preferencialmente no início da manhã.",
  consorcio: [],
  pragasComuns: "Monitorar folhas e usar controle biológico.",
  colheitaPontoIdeal: "Colher no ponto indicado pelo ciclo da espécie.",
  importanciaAmbiental: "Contribui para a soberania alimentar e educação ambiental comunitária.",
};

const CONTEUDO_POR_NOME: Record<string, ConteudoEspecie> = {
  "jambu": {
    "imagemUrl": "/images/especie-jambu.jpg",
    "conteudoEducativo": {
      "resumo": "Hortaliça amazônica emblemática rica em espilantol, de rebrote vigoroso e ciclo rápido.",
      "preparoSolo": "Canteiro elevado com 30% de composto orgânico curtido ou húmus de minhoca e boa drenagem.",
      "dicasRega": "Manter o solo úmido diariamente nas horas mais frescas (início da manhã ou fim da tarde), evitando encharcar o colo.",
      "consorcio": [
        "Cebolinha",
        "Chicória-do-pará",
        "Alface crespa"
      ],
      "pragasComuns": "Pulgões em brotos jovens; controlar com calda de sabão neutro ou óleo de neem diluído.",
      "colheitaPontoIdeal": "Entre 40 e 50 dias após o plantio, cortando as hastes com tesoura limpa a 5 cm do solo para estimular novos brotos.",
      "importanciaAmbiental": "Valoriza a agrobiodiversidade paraense e garante renda e segurança alimentar em áreas urbanas de Cametá."
    }
  },
  "alface crespa": {
    "imagemUrl": "/images/especie-alface.jpg",
    "conteudoEducativo": {
      "resumo": "Folhosa sensível ao calor intenso da Amazônia; beneficia-se de sombrite 50% no horário de pico solar.",
      "preparoSolo": "Solo leve, bem aerado, pH próximo a 6,0–6,5 e cobertura morta com palha seca para reter umidade.",
      "dicasRega": "Regas diárias suaves na base das folhas, reduzindo risco de fungos foliares.",
      "consorcio": [
        "Cenoura",
        "Rabanete",
        "Manjericão"
      ],
      "pragasComuns": "Lesmas e caracóis em períodos chuvosos; usar armadilhas de cinza vegetal ao redor do canteiro.",
      "colheitaPontoIdeal": "Antes do pendoamento, quando a roseta estiver firme e volumosa (~35 a 42 dias).",
      "importanciaAmbiental": "Permite rotação rápida de culturas e aproveitamento de composto orgânico gerado na própria escola."
    }
  },
  "tomate cereja": {
    "imagemUrl": "/images/especie-tomate.jpg",
    "conteudoEducativo": {
      "resumo": "Cultivar rústica de alta produtividade em sistemas agroecológicos tutorados com bambu.",
      "preparoSolo": "Cova profunda enriquecida com composto, cinza de madeira (potássio) e esterco bovino bem curtido.",
      "dicasRega": "Irrigar a cada 2 dias diretamente no solo; evitar molhar as folhas para prevenir requeima.",
      "consorcio": [
        "Manjericão",
        "Cravo-de-defunto",
        "Alho-poró"
      ],
      "pragasComuns": "Mosca-branca e broca-do-fruto; o consórcio com manjericão reduz significativamente a infestação.",
      "colheitaPontoIdeal": "Frutos totalmente avermelhados ou alaranjados brilhantes, colhidos com cálice para maior durabilidade.",
      "importanciaAmbiental": "Atrai polinizadores nativos e demonstra o manejo integrado de pragas sem agrotóxicos."
    }
  },
  "manjericao": {
    "imagemUrl": "/images/especie-manjericao.jpg",
    "conteudoEducativo": {
      "resumo": "Erva aromática e medicinal essencial como planta companheira para atrair abelhas sem ferrão.",
      "preparoSolo": "Solo fértil e drenado; tolera bem canteiros mistos nas bordaduras da horta.",
      "dicasRega": "Regar a cada 2 dias sem encharcar. Podar pendões florais se desejar prolongar a produção de folhas.",
      "consorcio": [
        "Tomate cereja",
        "Pimentão",
        "Couve-manteiga"
      ],
      "pragasComuns": "Raramente atacado; atua como repelente natural de insetos indesejados.",
      "colheitaPontoIdeal": "Podar os ramos superiores acima de um nó foliar a partir de 45–55 dias.",
      "importanciaAmbiental": "Sustenta polinizadores nativos como meliponíneos e fortalece hortas biodiversas."
    }
  },
  "couve-manteiga": {
    "imagemUrl": "/images/especie-couve.jpg",
    "conteudoEducativo": {
      "resumo": "Brássica perene de colheita contínua, rica em cálcio, ferro e fibras para merenda e consumo familiar.",
      "preparoSolo": "Canteiro rico em matéria orgânica; amontoar terra ao redor do caule a cada 30 dias.",
      "dicasRega": "Irrigação regular a cada 2 dias; em dias muito secos, reforçar a cobertura morta.",
      "consorcio": [
        "Alface",
        "Coentro",
        "Hortelã"
      ],
      "pragasComuns": "Lagarta-da-couve e pulgão-cinzento; monitorar o verso das folhas e aplicar extrato de neem ou remoção manual.",
      "colheitaPontoIdeal": "Retirar as folhas mais baixas e desenvolvidas mantendo o broto apical intacto.",
      "importanciaAmbiental": "Produz alimento por meses seguidos na mesma cova, otimizando o uso do espaço comunitário."
    }
  },
  "quiabo": {
    "imagemUrl": "/images/especie-quiabo.jpg",
    "conteudoEducativo": {
      "resumo": "Planta rústica altamente adaptada ao clima tropical de Cametá, tolerante ao calor intenso.",
      "preparoSolo": "Solo profundo com espaçamento generoso (50×40 cm) e adubação orgânica de base.",
      "dicasRega": "Necessidade hídrica baixa após estabelecimento; irrigar a cada 4 dias evitando excesso de água.",
      "consorcio": [
        "Feijão-de-corda",
        "Milho crioulo",
        "Abóbora"
      ],
      "pragasComuns": "Pulgões e percevejos no início da floração.",
      "colheitaPontoIdeal": "Colher cápsulas tenras com 8 a 12 cm antes de ficarem fibrosas (testar quebrando a ponta).",
      "importanciaAmbiental": "Espécie resiliente de baixo consumo hídrico, ideal para demonstrar economia de água na horta."
    }
  },
  "acaizeiro": {
    "imagemUrl": "/images/especie-acai.jpg",
    "conteudoEducativo": {
      "resumo": "Palmeira nativa da várzea amazônica manejada em viveiros para quintais agroflorestais e recomposição de margens.",
      "preparoSolo": "Substrato de viveiro com terra preta, fibra de caroço de açaí triturada e esterco curtido em sacos de 2 kg.",
      "dicasRega": "Manter as mudas sob sombrite 50% com rega a cada 2 dias até atingirem 40 cm de altura para doação.",
      "consorcio": [
        "Cupuaçuzeiro",
        "Andiroba",
        "Cacau nativo"
      ],
      "pragasComuns": "Manchas foliares se houver excesso de umidade sem ventilação entre os sacos.",
      "colheitaPontoIdeal": "Expedição de mudas do viveiro entre 150 e 180 dias, quando o sistema radicular estiver firme.",
      "importanciaAmbiental": "Eixo central da sociobiodiversidade do Baixo Tocantins e recuperação de matas ciliares."
    }
  },
  "coentro-do-para": {
    "imagemUrl": "/images/especie-coentro-para.jpg",
    "conteudoEducativo": {
      "resumo": "Também chamado de chicória-do-pará, tempero indispensável na culinária regional amazônica.",
      "preparoSolo": "Canteiro sombreado rico em composto orgânico fino.",
      "dicasRega": "Manter umidade moderada a cada 2 dias; tolera períodos chuvosos melhor que o coentro comum.",
      "consorcio": [
        "Jambu",
        "Cebolinha",
        "Pimenta-de-cheiro"
      ],
      "pragasComuns": "Baixa incidência de pragas devido ao aroma intenso das folhas.",
      "colheitaPontoIdeal": "Folhas basais bem expandidas aos 45–50 dias; cortar próximo à base.",
      "importanciaAmbiental": "Preserva saberes alimentares tradicionais em oficinas de educação ambiental."
    }
  }
};


/** Devolve imagem e conteúdo educativo para o nome popular, com padrão para espécie nova. */
export function conteudoDaEspecie(nomePopular: string): ConteudoEspecie {
  const achado = CONTEUDO_POR_NOME[normalizeText(nomePopular)];
  return achado ?? { imagemUrl: IMAGEM_ESPECIE_PADRAO, conteudoEducativo: CONTEUDO_ESPECIE_PADRAO };
}
