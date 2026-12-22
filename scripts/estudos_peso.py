# Conteúdo das seções "Peso e dimensões" e "Cargas indivisíveis e escolta" da aba Estudos.
# Fonte: slides do OTECI XIII (2023), resumidos e conferidos com o MBFT. Rode: python3 scripts/estudos_peso.py
import json, os
P = os.path.join(os.path.dirname(__file__), '..', 'public', 'estudos.json')
IMG = 'estudos/img/'

peso = [
# ---------------- Conceitos
dict(grupo="1. Conceitos básicos", titulo="Tara, lotação, PBT, PBTC e CMT", texto=
"""- **Tara:** peso do próprio veículo, com carroçaria, equipamentos, ==pelo menos 90% de combustível==, ferramentas, estepe e extintor.
- **Lotação:** carga útil máxima, ==incluindo condutor e passageiros== (em kg, no veículo de carga).
- **PBT (peso bruto total):** o máximo que o veículo pode passar ao pavimento.
- **PBTC (combinado):** o mesmo, para caminhão-trator + semirreboque(s) ou caminhão + reboque(s).
- **CMT (capacidade máxima de tração):** o máximo que a unidade tratora consegue puxar, ==já incluído o PBT dela==. Quem define é o fabricante.
> **Fórmula:** PBT = TARA + LOTAÇÃO"""),
dict(grupo="1. Conceitos básicos", titulo="Limite legal, técnico e regulamentar", imagem=IMG+"limites.svg",
 legenda="O limite que vale na fiscalização é o menor dos dois.", texto=
"""- **Limite legal:** pesos máximos da ==Res. Contran 882/21== (PTE, PBT e PBTC), respeitando também a placa de sinalização da via.
- **Limite técnico:** o que o fabricante fixou (plaqueta). ==CTB, art. 100==: nenhum veículo pode andar com peso acima do fixado pelo fabricante.
- **Limite regulamentar:** o ==menor== entre o legal e o técnico.
> **Bizu:** primeiro descubra os dois limites, depois fique com o menor. Só então aplique a tolerância (se for balança)."""),
dict(grupo="1. Conceitos básicos", titulo="Inscrições técnicas (plaqueta)", texto=
"""Regra: ==Res. Contran 882/21, Anexo VI==. Plaqueta ou etiqueta adesiva resistente ao tempo, com caracteres contrastantes (ou em alto/baixo relevo).
Obrigatórias para veículos com ==PBT acima de 3,5 t==:
| Veículo | O que deve constar |
| Reboque/semirreboque novo ou alterado | tara, lotação, peso por eixo e PBT |
| Automotor novo acabado | tara, lotação, PBT, peso por eixo e CMT |
| Automotor novo inacabado | PBT, peso por eixo e CMT |
| Recebeu carroçaria/implemento | tara e lotação (complementa o fabricante) |
| Já licenciado e alterado (estrutura, eixos, capacidade) | tara, lotação, PBT e peso por eixo, respeitada a CMT |
> **Pegadinha:** inscrição só em ==pintura== é aceita apenas em veículos ==fabricados até 2008==.
Sem inscrição: **675-00** (art. 230, XXI) ou **696-30** (art. 237), conforme o caso."""),
# ---------------- Eixos e dimensões
dict(grupo="2. Eixos e dimensões", titulo="Como reconhecer os eixos", texto=
"""- **Rodagem simples:** 1 pneu de cada lado. **Rodagem dupla:** 2 pneus de cada lado.
- **Eixo isolado:** distância até o eixo vizinho ==maior que 2,40 m==.
- **Conjunto de eixos:** eixos com entre-eixos ==entre 1,20 m e 2,40 m==.
- **Duplo direcional:** dois eixos direcionais com entre-eixos ==de 1,20 m ou mais==.
- **Tandem:** dois ou mais eixos formando ==um conjunto integral de suspensão== (motriz ou não).
- **Não em tandem:** os eixos estão próximos, mas cada um tem sua suspensão."""),
dict(grupo="2. Eixos e dimensões", titulo="Limites de peso por eixo", imagem=IMG+"eixos.svg",
 legenda="Limites por eixo e conjunto de eixos (Res. Contran 882/21).", texto=
"""> **Bizu da soma:** uma carreta (cavalo 6x4 + semirreboque de 3 eixos) soma eixo dianteiro + tandem duplo + tandem triplo: ==6 + 17 + 25,5 = 48,5 t==. Compare sempre com o PBTC e com o limite técnico."""),
dict(grupo="2. Eixos e dimensões", titulo="Dimensões permitidas", imagem=IMG+"dimensoes.svg",
 legenda="Dimensões máximas sem autorização (Res. Contran 882/21).", texto=
"""- **Altura:** 4,40 m. **Largura:** 2,60 m.
- **Balanço traseiro** (veículo simples): até 60% do entre-eixos, ==no máximo 3,50 m==. A ==carga não entra== no cálculo do balanço traseiro.
Na medição de largura, comprimento e balanço **não contam**: luzes, correntes de pneu, limpadores, placas, retrovisores, tubos de admissão de ar, degraus e estribos, engate, olhais de amarração e lonas, e rampas/plataformas recolhidas (até 10 mm) ou em ordem de marcha (até 200 mm)."""),
dict(grupo="2. Eixos e dimensões", titulo="Dimensões autorizadas e exceções", texto=
"""Três situações diferentes:
- **Permitidas:** as da Res. 882/21, sem precisar de nada.
- **Autorizadas:** acima dos limites, com ==AET do DNIT (Res. 11/22)==. Ex.: máquinas, colheitadeiras, cargas indivisíveis.
- **Excepcionalidades:** resoluções específicas do Contran para certos transportes. Os slides citam as ==Res. 735/18, 791/20, 794/20 e 812/20== (exemplos nas fotos: cegonheiro, transporte de animais, fardos de algodão e contêiner).
> Antes de autuar dimensão, pergunte: existe uma exceção ou uma AET para esse caso?"""),
# ---------------- Aferição
dict(grupo="3. Aferição de peso", titulo="Balança x documento fiscal", texto=
"""| | Balança rodoviária | Documento fiscal |
| Quando usar | ==É a regra== (pública ou particular) | Exceção |
| Tolerância PBT/PBTC | ==5%== *(7,5% biodiesel B-100)* | ==Sem tolerância (0%)== |
| Tolerância por eixo (PTE) | ==12,5%== *(≤ 50 t só se PBT/PBTC exceder)* | Não se aplica |
| CMT | sem tolerância (0%) | sem tolerância (0%) |
| Peso usado | peso aferido | peso da carga declarado (DANFE, DACTE ou DAMDFE) + tara |
Exceções de tolerância no documento fiscal: ==7,5% para biodiesel B-100== e ==5% para tanque (líquido/gasoso) licenciado 2000–2007 com AE== (Res. 882/21; nunca na CMT).
> Documento fiscal sem o peso da carga: infração **696-30** (art. 237) ou **684-01** (AET DNIT 11/22), podendo encaminhar à balança ou reter para documento substituto. Veículo sem nota fiscal não é infração de trânsito, mas pode ir à balança.
> **GNV/Elétrico/Híbrido/Hidrogênio (Res. 1.105/24):** +1 t no PBT/PBTC e 7 t no eixo dianteiro simples."""),
dict(grupo="3. Aferição de peso", titulo="MR, MC, LR e EV no auto", imagem=IMG+"medicoes.svg",
 legenda="Exemplo: combinação com limite de 57 t pesada em balança.", texto=
"""- **MR (medição realizada):** peso da balança, ou peso do documento fiscal + tara.
- **MC (medição considerada):** no excesso de peso, ==sempre igual à MR==.
- **LR (limite regulamentar):** limite + tolerância (quando houver).
- **EV (excesso verificado):** ==EV = MC − LR==.
**No campo Equipamento:** balança → descrição \"Balança rodoviária\", marca, modelo e número de série. Documento fiscal → selecione \"DOC. FISCAL\" em Tipo de Comprovação e informe tipo/nº do documento nas observações."""),
dict(grupo="3. Aferição de peso", titulo="Quem é o infrator no excesso de peso", texto=
"""- **Embarcador:** quando é o ==único remetente== e a balança mostra peso ==maior que o declarado==.
- **Transportador:** quando a carga vem de ==mais de um embarcador==, ou sem documento fiscal, ou sem peso declarado. ==Transportador é sempre o proprietário da unidade tratora.==
- **Solidária (os dois):** quando o ==peso declarado já é maior que o limite==.
| Situação | Infrator |
| Sem documento fiscal | Transportador |
| Único remetente, declarou menos que o aferido | Embarcador |
| Único remetente, peso não declarado | Transportador |
| Único remetente, declarou acima do limite | Embarcador + transportador |
| Vários remetentes | Transportador |
Códigos: **683-11** (PBT/PBTC), **683-12** (por eixo), **683-13** (PBT/PBTC e eixo), art. 231, V.
> **Solidária = um auto só.** Escreva \"Responsabilidade solidária\" logo no início das observações. Base: Res. Contran 547/15."""),
dict(grupo="3. Aferição de peso", titulo="O que escrever nas observações", texto=
"""Quatro blocos:
- **Responsabilidade (primeiro item!):** \"Responsabilidade solidária\", \"exclusiva do embarcador\" ou \"exclusiva do transportador\".
- **Veículo:** configuração (Port. Senatran 268/22), placas dos outros veículos, PBT/PBTC ou CMT e a tolerância aplicada, taras e comprimento total (se o PBTC depender dele).
- **Carga:** peso declarado, tipo, número/série e CNPJ do emissor do documento fiscal.
- **Dados complementares e amparo:** certificação Inmetro da balança, número da AET (ou registro de ausência/vencida), medida administrativa adotada e legislação aplicável (art. 100 do CTB p/ CMT e limite técnico).
> **Não cite normas internas** (manuais, notas técnicas) no auto.
Informações que o MBFT exige: no excesso de PBT/PBTC, o número dos documentos fiscais; no desacordo com a AET, as dimensões medidas e as da AET; na AET vencida, a data de validade."""),
# ---------------- Enquadramentos
dict(grupo="4. Principais enquadramentos", titulo="Tabela rápida de enquadramentos", texto=
"""| Situação | Código | Artigo |
| Excesso de PBT/PBTC | 683-11 | 231, V |
| Excesso por eixo | 683-12 | 231, V |
| Excesso PBT/PBTC e eixo | 683-13 | 231, V |
| Excede CMT até 600 kg | 688-20 | 231, X |
| Excede CMT de 601 a 1.000 kg | 689-00 | 231, X |
| Excede CMT acima de 1.000 kg | 690-40 | 231, X |
| Sem inscrição de tara e demais | 675-00 | 230, XXI |
| Inscrição/identificação em desacordo ou NF sem peso | 696-30 | 237 |
| Não entrar na balança | 606-82 | 209 |
| Eixo indevidamente suspenso (carregado) | 606-83 | 209 |
| Recusar ir à balança (ordem do PRF) | 583-50 | 195 |
| Local/horário proibido (ex.: restrição de feriado) | 574-61 | 187, I |
| Dimensão acima do limite sem AET | 682-31 | 231, IV |
| Carga nas partes externas | 694-73 | 235 |
| Em desacordo com a AET | 684-01 | 231, VI |
| AET vencida | 684-02 | 231, VI |
| Condutor sem curso (CETCI no RENACH) | 774-91 | 162, VII |
| Entregar a condutor sem curso | 778-11 | 164 |
| Sem documento de porte obrigatório (AET válida) | 691-20 | 232 |
| Recusar entregar AET ou NF (carga indivisível) | 697-10 | 238 |
> Fiscalizar excesso de peso é ==atividade obrigatória== do agente."""),
dict(grupo="4. Principais enquadramentos", titulo="Comprimento: art. 235 ou 231, IV?", imagem=IMG+"comprimento.svg",
 legenda="Carga que ultrapassa o comprimento do veículo (carreta: 19,30 m — Res. 1.005/2024).", texto=
"""Se a carga sobra para fora e a carreta (trator + semirreboque) fica com ==até 19,30 m== (Res. Contran 1.005/2024), é **694-73** (art. 235). Passou de ==19,30 m== sem AET, é **682-31** (art. 231, IV)."""),
dict(grupo="4. Principais enquadramentos", titulo="Desacordo com a AET: casos comuns", texto=
"""Todos são **684-01** (art. 231, VI):
- trecho ou percurso não autorizado
- horário não autorizado
- dados técnicos diferentes das inscrições (tara, CMT, entre-eixos)
- dimensões do veículo ou da carga em desacordo
- configuração de eixos e limites de peso
- tipo de tração da unidade tratora
- AET da Res. DNIT 11/22 sem peso declarado no documento fiscal
- divergência no serviço de escolta
> **Sempre consulte o SIAET** antes de autuar."""),
dict(grupo="4. Principais enquadramentos", titulo="Quando o PBTC cai para 57 t", imagem=IMG+"pbtc57.svg",
 legenda="Nesses 4 casos, o limite legal do PBTC passa a ser 57 t.", texto=
"""Combinação que só poderia passar de 57 t com AET volta ao limite de ==57 t== quando está sem AET, com AET vencida, fora do trecho autorizado ou com AET falsa (que também é crime, art. 299 do Código Penal)."""),
# ---------------- Medidas
dict(grupo="5. Medidas administrativas", titulo="Transbordo, remanejamento, retenção e remoção", texto=
"""**Princípio da oportunização:** dê ao responsável a chance de regularizar.
- **Transbordo** (art. 269, VIII): tirar o excesso. É ==condição para seguir viagem==, por conta do proprietário (art. 275).
- **Remanejamento:** mover a carga no veículo para ==ajustar o peso entre os eixos==.
- **Retenção:** até regularizar.
- **Remoção:** se não der para resolver na hora (art. 275, parágrafo único), o veículo vai para o depósito.
Outras saídas: chassi deslizante (slider), trocar a unidade tratora, instalar implemento (aumento de PBTC), desmembrar a combinação ou emitir AET.
> **Art. 270, § 5º:** o agente pode não reter na hora ==transporte coletivo com passageiros, produto perigoso ou perecível== (inclui carga viva), se houver segurança."""),
# ---------------- Prática
dict(grupo="6. Pratique", titulo="Exercício 1: documento fiscal", texto=
"""Combinação com ==tara total de 22 t== e ==38 t de carga== declaradas no documento fiscal. O limite regulamentar do PBTC é ==57 t==. Não há balança. Qual o excesso?""",
 resposta="""MR = 22.000 + 38.000 = ==60.000 kg==. MC = 60.000 kg.
Por documento fiscal ==não há tolerância==: LR = 57.000 kg.
EV = 60.000 − 57.000 = ==3.000 kg==. Enquadramento: **683-11**."""),
dict(grupo="6. Pratique", titulo="Exercício 2: balança", texto=
"""Uma combinação com limite de ==74 t== passa na balança e marca ==81.500 kg==. Qual o excesso?""",
 resposta="""Na balança aplica-se a tolerância de 5%: LR = 74.000 + 5% = ==77.700 kg==.
EV = 81.500 − 77.700 = ==3.800 kg==. Enquadramento: **683-11**."""),
dict(grupo="6. Pratique", titulo="Exercício 3: tara + nota", texto=
"""Sem balança. O veículo tem ==tara de 9.910 kg== e o documento fiscal declara ==26.110 kg== de carga. O limite regulamentar é ==29.000 kg==. Qual o excesso?""",
 resposta="""MR = tara + carga declarada = 9.910 + 26.110 = ==36.020 kg==. Sem tolerância (documento fiscal).
EV = 36.020 − 29.000 = ==7.020 kg==.
Se o embarcador é o único remetente e declarou acima do limite, a responsabilidade é ==solidária== (embarcador + transportador), num auto só."""),
]

ci = [
dict(grupo="1. Conceitos", titulo="O que é carga indivisível", texto=
"""Carga ==unitária== que, embarcada, ==passa dos limites de peso ou dimensão==, ou que precisa de veículo próprio (lotação, estrutura, suspensão e direção adequadas).
Três perguntas:
- É uma unidade só?
- Embarcada, passa dos limites?
- Ou exige veículo especial?
Exemplos: pás, naceles e torres eólicas; vagões, aeronaves e barcos; transformadores, reatores e caldeiras; guindastes e máquinas; máquinas agrícolas, estruturas metálicas e silos."""),
dict(grupo="1. Conceitos", titulo="É carga indivisível?", texto=
"""Uma piscina de ==7 m × 3,20 m × 1,40 m== vai num veículo de 2,50 m de largura, sobrando 35 cm de cada lado. É carga indivisível?""",
 resposta="""**Sim.** É uma unidade só e, embarcada, fica com ==3,20 m de largura==, acima dos 2,60 m permitidos. Precisa de AET."""),
dict(grupo="1. Conceitos", titulo="Veículo especial, conjunto transportador e escolta", texto=
"""- **Veículo especial:** feito para levar carga indivisível ou com equipamento que é carga permanente. Ex.: prancha (pranchão), carreta extensível, linha de eixos, guindaste, autobomba de concreto, perfuratriz, subestação móvel, usina de asfalto.
> ==Proibido levar carga que não é indivisível em veículo especial.==
- **Conjunto transportador:** o veículo ou a combinação usada no transporte.
- **Escolta:** acompanhamento do conjunto que passa dos limites. Feita por ==empresa credenciada pela PRF== ou pela ==própria PRF (escolta dedicada)==."""),
dict(grupo="1. Conceitos", titulo="Carga composta", texto=
"""Duas ou mais cargas indivisíveis juntas. Só pode se:
- ==não criar novos excessos== (altura, largura, comprimento)
- não tiver ==excesso longitudinal==
- comprimento até ==30 m==
- PBTC até ==74 t=="""),
dict(grupo="1. Conceitos", titulo="Tipos de AET (Res. DNIT 11/22)", texto=
"""| | Viagem única | Anual | Máquinas agrícolas |
| Validade | 90 dias, ==1 viagem== | até 1 ano | até 90 dias |
| Viagens | uma | várias | várias |
| Percurso | definido | todas as rodovias federais | autorizado |
| Carga | ==vinculada== (doc. fiscal) | não vinculada | segmento agrícola |
| Comprimento | conforme AET | 30 m | 25 m |
| Largura | conforme AET | 3,20 m | 3,20 m |
| Altura | conforme AET | 4,40 m | 4,95 m |
| PBTC | conforme AET | 57 t | 57 t |
**Regras gerais:** horário normal ==do amanhecer ao pôr do sol==, inclusive fins de semana e feriados. Pode voltar vazio ou com o equipamento do próprio transporte.
> A AET anual ==não permite excessos== de peso e permite trânsito noturno em pista múltipla com separação física."""),
# ---------------- Fiscalização
dict(grupo="2. Fiscalização", titulo="Condutor: CNH e CETCI", texto=
"""- CNH válida e compatível.
- Curso de Transporte de Carga Indivisível (==CETCI==, Res. Contran 789/20), averbado na CNH.
Sem o curso: **774-91** (art. 162, VII). Quem entregou o veículo: **778-11** (art. 164)."""),
dict(grupo="2. Fiscalização", titulo="Documentos do transporte", texto=
"""- CRLV dos veículos.
- ==AET== (porte obrigatório). ==Consulte sempre no SIAET== do DNIT.
- ==Documento fiscal== da carga, com o ==peso bruto declarado== (porte junto com a AET).
> A Tarifa de Utilização da Via (TUV) ==não é exigível== na fiscalização.
A fiscalização pode ser feita ==a qualquer momento== da viagem, pela PRF e pelo DNIT."""),
dict(grupo="2. Fiscalização", titulo="Sinalização especial", imagem=IMG+"sinalizacao.svg",
 legenda="Modelo das faixas de sinalização especial.", texto=
"""Adesivo no veículo ou sobre placa (metal, madeira ou similar), podendo ser bipartido (até 5 cm), sem atrapalhar a sinalização do veículo."""),
dict(grupo="2. Fiscalização", titulo="Analisando a AET: o que conferir", texto=
"""\"Já tem AET, então está tudo certo?\" ==Não==. Confira:
- número no SIAET, descrição da carga, origem e destino
- ==percurso autorizado== e ==validade==
- dados dos veículos e ==entre-eixos== (medição fundamental!)
- desenho esquemático: o conjunto deve ==corresponder ao desenho==, senão é **684-01** (art. 231, VI)
- horário, velocidade e escoltas
| Item da AET | Como comparar |
| Comprimento, excessos, altura, peso da carga | é ==limite== (pode ser menor) |
| Largura, CMT, taras | ==valor exato== |
> Assinatura na AET ==não é exigível==."""),
# ---------------- Peso CI
dict(grupo="3. Limites de peso na carga indivisível", titulo="Tabela de limites (AET)", texto=
"""| Conjunto | Entre-eixos | 2 pneus | 4 pneus | 8 pneus |
| Isolado | ee > 2,40 m | 7,5 t | 12 t | 16 t |
| Duplo direcional | 1,20 a 2,40 m | 15 t | - | - |
| Tandem duplo | 1,35 a 1,50 m | - | 22 t | 24 t |
| Tandem duplo | 1,50 a 2,40 m | - | 24 t | 24 t |
| Tandem triplo | 1,35 a 1,50 m | - | 28,5 t | 34,5 t |
| Tandem triplo | 1,50 a 2,40 m | - | 30 t | 36 t |
| Eixos múltiplos (por eixo) | 1,35 a 1,50 m | - | 9,3 t | 11,3 t |
| Eixos múltiplos (por eixo) | 1,50 a 2,40 m | - | 10 t | 12 t |
> O limite de um conjunto depende do ==entre-eixos==. Por isso, meça sempre."""),
dict(grupo="3. Limites de peso na carga indivisível", titulo="Intervalos de entre-eixos", texto=
"""Três faixas: ==1,50 a 2,40 m==, ==1,35 a 1,50 m== e ==menos de 1,35 m==.
- A medida ==não precisa ser exata==: basta estar dentro do intervalo autorizado.
- Vale a reciprocidade: intervalo e peso por eixo correspondentes, ==sem exigir nova AET==.
- Menos de 1,35 m: até 2016 eram 9,3 t por eixo; desde 2017 segue a Res. 882/21."""),
dict(grupo="3. Limites de peso na carga indivisível", titulo="Estudo de caso: LL, LT, LR, LA e LC", texto=
"""Cavalo com eixo isolado (2 pneus) e tandem duplo com entre-eixos de ==1,40 m==.
| | Eixo isolado | Tandem duplo |
| LL (limite legal, tabela) | 7,5 t | 22 t |
| LT (técnico: veículo ou pneu) | 7,1 t | 23 t |
| **LR = menor** | **7,1 t** | **22 t** |
| LA (autorizado na AET) | 6 t | 19 t |
| **LC = menor** | **6 t** | **19 t** |
- LR (limite regulamentar) = 7,1 + 22 = ==29,1 t==
- LC (limite considerado) = 6 + 19 = ==25 t==
> O limite técnico pode vir do ==veículo ou do pneu==. Use sempre o menor."""),
# ---------------- Escolta
dict(grupo="4. Serviço de escolta", titulo="Empresa, veículo e motorista de escolta", texto=
"""Base: art. 20, V do CTB (a PRF credencia e fiscaliza) e o Regulamento dos Serviços de Escolta (RSE).
- **Empresa:** credenciada na PRF, frota mínima; ==PRF não pode ser sócio==.
- **Veículo:** vinculado à empresa, pintura padrão, ==CVVE== (Certificado de Vistoria) e equipamentos (art. 24 do RSE): extintores, cones, luvas de raspa, iluminação com alimentação independente, dispositivo luminoso no teto, meio de comunicação.
- **Motorista:** ==LME== (Licença de Motorista de Escolta) e ==uniforme laranja==.
**Porte obrigatório:** CVVE, LME, FVCE (Formulário de Vistoria de Cargas Especiais), AET e documento fiscal (com peso).
> Se a AET não bate com o conjunto ou a carga (exceto peso/dimensão menor), a escolta ==não pode começar== até regularizar (art. 34, V, RSE)."""),
dict(grupo="4. Serviço de escolta", titulo="Infrações do serviço de escolta", texto=
"""**Motorista:** LME/CNH vencida, suspensa ou falsa; sem LME; sem portar LME, CVVE, FVCE, AET ou documento fiscal; sem uniforme ou em mau estado; à noite sem colete; descumprir procedimentos de segurança (arts. 36 a 45); não fazer paradas; não sinalizar a retaguarda; desobedecer a equipe PRF; levar pessoas estranhas.
**Empresa:** sem credencial ou credencial suspensa/cancelada; veículo sem CVVE ou vistoria vencida há mais de 30 dias; veículo ou equipamentos em mau estado; motorista sem LME ou CNH regular; não enviar o FVCE; AET em desacordo; atrasar ou ficar sem escolta PRF quando exigida.
**Medidas de segurança:** trocar o motorista ou o veículo de escolta, reter para regularizar e as medidas do CTB."""),
dict(grupo="4. Serviço de escolta", titulo="Etapas da escolta", texto=
"""1. **Planejamento:** analisar a AET, a carga e o trajeto; pedir apoio externo (concessionária, energia, telefonia, pedágio, obras, ferrovia); definir pontos de parada, tempos e se haverá ultrapassagens.
2. **Fiscalização:** conjunto transportador, FVCE, documentos e equipamentos da escolta e ==etilômetro== nos condutores.
3. **Briefing** com todos.
4. **Execução:** ingresso na via, posicionamento das viaturas, velocidade da AET e paradas curtas para liberar o trânsito.
5. **Registro** posterior.
> **Pane ou acidente:** o ==transportador== sinaliza e remove a carga. O fluxo deve voltar ==em até 24 h==. Plano de contingência em até 6 h (cargas acima dos limites do art. 24 da norma do DNIT)."""),
dict(grupo="5. Crimes", titulo="Crimes ligados à carga indivisível", texto=
"""- **Uso de documento falso** (CP, art. 304): reclusão de 2 a 6 anos e multa.
- **Falsidade ideológica** (CP, art. 299): inserir ou omitir declaração para alterar a verdade. Reclusão de 1 a 5 anos e multa.
> **Infração penal x administrativa:** AET adulterada (ex.: largura mudada no documento) é crime. Conjunto que só não bate com uma AET verdadeira é infração de trânsito (**684-01**, art. 231, VI), e sem AET, **682-31** (art. 231, IV).
Lembre: AET falsa também derruba o limite do PBTC para ==57 t==."""),
]

d = json.load(open(P))
keep = [s for s in d['secoes'] if s['id'] not in ('peso-dimensoes', 'cargas-indivisiveis')]
keep += [
  dict(id='peso-dimensoes', titulo='Peso e dimensões', descricao='Capacidade, limites, aferição, auto de infração, enquadramentos e medidas.', itens=peso),
  dict(id='cargas-indivisiveis', titulo='Cargas indivisíveis e escolta', descricao='Conceitos, AET, limites de peso, escolta e crimes.', itens=ci),
]
d['secoes'] = keep
json.dump(d, open(P, 'w'), ensure_ascii=False, indent=1)
print(len(peso), len(ci))
