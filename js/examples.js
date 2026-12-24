// Example postings for the page's "Try an example" list and for the tests.
// Every company here is made up. The wording follows patterns found in real postings.

/**
 * Made-up postings that show what the scanner finds.
 */
export class Examples {
  static LIST = [
    {
      id: "worldwide-with-limits",
      name: "English: \"Remote, Worldwide\" with limits in the text",
      title: "Senior Backend Engineer",
      label: "Remote - Worldwide",
      text: `Senior Backend Engineer (Go / PostgreSQL)
Location: Remote - Worldwide

About Northwind Relay (a made-up company)
We are a fully distributed team of 40 and we hire globally. We build payment routing for marketplaces.

What you will do
- Design and run Go services that move money between ledgers.
- Own reliability for the settlement pipeline, including a shared on-call rotation.

What we need
- 5+ years building backend systems in Go, Rust or Java.
- Fluent English, written and spoken.
- This role is open to candidates based in Mexico, Colombia or El Salvador.
- You will need at least 4 hours of overlap with US Eastern Time (ET) on working days.

How we work
- Full-time employment through our employer of record. We do not work with agencies.
- The whole team meets in person twice a year for a team week. Travel is paid.
- We will ship a company laptop to you before your first day.
- Compensation varies by location and is adjusted to the local market.`,
    },
    {
      id: "japan-full-remote",
      name: "Japanese: フルリモート with first-day attendance",
      title: "バックエンドエンジニア(Go)",
      label: "フルリモート",
      text: `【業務委託】バックエンドエンジニア(Go)/フルリモート
会社名:株式会社あおぞらリレー(架空の会社です)

■ 業務内容
決済基盤のAPI開発、運用改善をお任せします。

■ 働き方
・フルリモート勤務です。全国どこからでも参画いただけます。
・ただし日本国内在住の方に限ります。
・入社初日はPC受け取りのため東京本社へ出社をお願いします。
・月1回程度、チームミーティングのため出社があります。
・稼働時間は10時〜19時を基本とします。

■ 必須スキル
・Goでの開発経験3年以上
・日本語ネイティブレベル

■ 契約形態
業務委託(準委任)。週4日以上稼働できる方。PCは貸与します。`,
    },
    {
      id: "china-remote",
      name: "Chinese: 全远程 with a city and fixed hours",
      title: "后端开发工程师(Rust)",
      label: "全远程",
      text: `后端开发工程师(Rust)· 全远程
公司:星河中继科技(虚构公司)

岗位职责
负责交易撮合系统的后端开发与性能优化。

工作方式
1. 全远程办公,团队分布在多个城市。
2. 仅限中国大陆的候选人,暂不考虑海外。
3. 工作时间为北京时间 10:00-19:00。
4. 入职当天需到上海办公室领取电脑。

任职要求
1. 三年以上 Rust 或 C++ 开发经验。
2. 英语流利,可作为工作语言。

合作方式
全职,签订劳动合同,缴纳五险一金。`,
    },
    {
      id: "germany-remote",
      name: "German: 100 % remote with office days",
      title: "Senior DevOps Engineer (m/w/d)",
      label: "100 % remote",
      text: `Senior DevOps Engineer (m/w/d) - 100 % remote
Firma: Nordlicht Relais GmbH (erfundenes Unternehmen)

Deine Aufgaben
Du betreibst unsere Kubernetes-Plattform auf AWS und baust die CI/CD-Pipelines aus.

So arbeiten wir
- Du arbeitest zu 100 % remote, vollständig ortsunabhängig.
- Voraussetzung ist ein Wohnsitz in Deutschland oder Österreich.
- Zwei Tage pro Monat triffst du das Team in Hamburg; an 2 Tagen pro Woche im Büro bist du in der Einarbeitung.
- Unsere Kernarbeitszeit ist 10 bis 15 Uhr.

Das bringst du mit
- Deutsch fließend in Wort und Schrift.
- Eine gültige Arbeitserlaubnis für Deutschland.

Wir bieten
- Unbefristete Festanstellung in Vollzeit. Laptop wird gestellt.`,
    },
    {
      id: "spain-remote",
      name: "Spanish: 100 % remoto with residence in Spain",
      title: "Desarrollador/a Full Stack",
      label: "100% remoto",
      text: `Desarrollador/a Full Stack (TypeScript) - 100% remoto
Empresa: Relevo Austral S.L. (empresa ficticia)

Qué harás
Desarrollarás nuestra plataforma de reservas con Next.js y Node.js.

Cómo trabajamos
- Trabajo 100% remoto desde cualquier lugar de España.
- Es imprescindible residir en España y contar con permiso de trabajo.
- Nos reunimos dos días por semana en la oficina de Valencia durante el primer mes.

Requisitos
- Inglés avanzado, nivel C1.

Ofrecemos
- Contrato indefinido a jornada completa.`,
    },
    {
      id: "open-contract",
      name: "English: a posting with few limits",
      title: "Technical Writer (contract)",
      label: "Remote - Anywhere",
      text: `Technical Writer for developer docs (contract)
Location: Remote - Anywhere

About Tidepool Relay (a made-up company)
We are a small remote-first team. Work from anywhere in the world.

The work
- Write and maintain API guides and tutorials for our open-source SDKs.

Working with us
- This is a contract role, paid per article. Freelancers are welcome.
- We work asynchronously. Any time zone is fine and there are no fixed working hours.
- No travel is required and there is no office to come to.
- You use your own laptop.
- Strong written English is required.`,
    },
  ];

  /**
   * Find an example by its id.
   *
   * :param id: The example's id.
   * :return: The example, or null.
   */
  static get(id) {
    for (const example of Examples.LIST) {
      if (example.id === id) {
        return example;
      }
    }
    return null;
  }
}
