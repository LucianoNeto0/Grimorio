# Checklist de revisão visual do Grimório

Direção antes do código: toda mudança visual segue estas regras, para o
aplicativo manter identidade própria em vez de voltar a ficar genérico.

- Raio concêntrico: cartão dentro de cartão desconta o respiro entre eles,
  usando os tokens de raio do `src/styles.css`.
- Borda translúcida derivada da cor do texto, para se misturar com qualquer
  tema e com cor personalizada. Borda de estado mantém a cor do estado.
- Gradiente com interpolação em OKLCH, sem mudar as cores finais dos temas.
- Lista que rola de lado ganha fade nas bordas, sem esconder o primeiro nem
  o último item e sem capturar o toque.
- Exagero só no momento pico: crítico e falha crítica ganham tamanho e
  brilho, rolagem normal continua discreta.
- Origem do toque: ficha expandida cresce da carta tocada e recolhe para
  ela, diálogo nasce do botão que abriu.
- Frequência de uso: ação repetida, como rolar dado e ajustar vida, tem
  animação abaixo de 300ms e resposta imediata. Animação caprichada fica
  para momento raro.
- Contador animado em mudança de valor: vida, mana, barras e XP contam até
  o valor novo, sem atrasar o dado salvo e sem animar na primeira abertura.
- Dado com peso: antecipação pequena ao apertar e pouso com achatamento
  suave, sem segurar o pedido de rolagem.
- Modo calmo sempre: movimento reduzido troca deslocamento e escala por
  fade curto, respeitando a preferência de efeitos animados da aba Visual.
- Ícones das abas Ficha, Dados, Personagens e Visual são intocáveis, sem
  redesenho, troca de tamanho ou de posição.
- Temas e visuais salvos respeitados: nenhuma mudança visual reseta cor
  personalizada, visual salvo nem ficha guardada.
- Teste no celular antes de dizer que está pronto, incluindo tema claro,
  tema escuro e um visual personalizado.
