// The site's words and photos as they stood when the editor was built (2026-12-27).
//
// This seeds a new database and nothing else. Once the editor is in use the DATABASE owns this
// content, so changing a word here changes nothing on the site. test.mjs proves it reproduces the
// pages as they were.

const p = (src, w, h, alt, at = null) => ({ src: `img/${src}`, w, h, alt, at });

export const SEED = {
  notice: { bar: { on: false, text: '', until: '' } },
  schedule: {
    services: [
      { name: 'Sunday School', strip: 'Sunday School', day: 'Sunday', start: '10:00', end: '11:00', detail: 'Bible classes for every age, from the youngest children to adults.' },
      { name: 'Morning Worship', strip: 'Sunday Morning', day: 'Sunday', start: '11:00', end: '12:00', detail: 'Our main service, with congregational singing and Bible preaching.' },
      { name: 'Sunday Evening', strip: 'Sunday Night', day: 'Sunday', start: '18:00', end: '19:00', detail: "A warm evening service to close the Lord's Day together." },
      { name: 'Wednesday Night', strip: 'Wednesday Night', day: 'Wednesday', start: '19:00', end: '20:00', detail: "Midweek Bible study and prayer, with Kids' Clubs for the children." },
    ],
    events: [
      { name: "Wednesday Kids' Clubs", day: 'Wednesday', when: 'PM', detail: 'A fun, lively program that helps our kids get excited about living for the Lord.' },
      { name: "Ladies' Missionary Fellowship", day: 'Monday', when: '7 PM', detail: 'Once a month on Monday evening at 7:00 PM, gathering our ladies around the cause of missions.' },
      { name: "Kids' Missionary Club", day: 'Monday', when: 'MO.', detail: "Once a month during Ladies' Fellowship, children learn about missionaries and their work." },
      { name: 'Bus Ministry', day: 'Sunday', when: 'AM', detail: 'Free transportation to Sunday morning service. Call the church to arrange a ride.' },
    ],
  },
  home: {
    hero: {
      title: 'Church How It Ought To Be',
      text: 'We are the church that ministers. We guide people to the Saviour and to the Scripture. You are invited to worship with us this Sunday.',
    },
    welcome: {
      label: 'Welcome',
      heading: 'We Need To Return To Truth And Right',
      lead: 'And to do it with love and grace.',
      text: 'Roanoke Baptist Church has ministered in Northeast Indiana since 1968. Our heart is simple: reach the lost with the gospel, grow believers in the Word of God, and send out disciples who make Him known.\n\nWe preach the Bible plainly, we sing with our whole hearts, and we welcome you just as you are. Whether you have been in church your whole life or are walking through the doors for the first time, there is a place for you and your family here.',
      photo: p('deepening-our-faith-2026.jpg', 1200, 960, 'Deepening Our Faith 2026, Colossians 2:7'),
    },
    banner: {
      label: 'A Verse To Stand On',
      heading: 'Stand For The Lord With Us',
      verse: '"Stand fast therefore in the liberty wherewith Christ hath made us free, and be not entangled again with the yoke of bondage."',
      ref: 'Galatians 5:1',
      photo: p('auditorium.jpg', 900, 358, 'Roanoke Baptist Church auditorium and pulpit'),
    },
  },
  church: {
    pastor: {
      heading: 'Meet Pastor Mike Tarr',
      role: 'Senior Pastor since 2008',
      text: 'Mike and Julie both graduated in the early 1990s from Hyles-Anderson College and have been married since June of 1993. Together they have two children, Carolann and Jason.\n\nSince 1995 they have served fulltime in church ministry, and Pastor Tarr has led Roanoke Baptist as senior pastor since 2008. His heart is to preach the Word faithfully and to shepherd this church family toward the Saviour.',
      photo: p('pastor-mike-and-julie-tarr.jpg', 800, 800, 'Pastor Mike and Julie Tarr'),
    },
    staff: [
      { name: 'Jason & Lauren Tarr', role: 'Assistant Pastor', text: 'Both graduated from Hyles-Anderson College and recently welcomed their daughter, Annika.', photo: p('jason-and-lauren-tarr.jpg', 800, 800, 'Jason and Lauren Tarr and their daughter Annika', [50, 8]) },
      { name: 'Jonathan & Emily Lakie', role: 'Youth Pastor & Assistant School Principal', text: 'Hyles-Anderson graduates (2004). After 15 years as youth pastor in Louisiana, God moved them to Roanoke Baptist.', photo: p('jonathan-and-emily-lakie.jpg', 800, 800, 'Jonathan and Emily Lakie and family', [50, 0]) },
      { name: 'James & Hannah Bradley', role: 'Bus Ministry Director & School Teacher', text: 'James holds two degrees from Lonestar Baptist College. Hannah is a 2022 graduate of Baptist College of America.', photo: p('james-and-hannah-bradley.jpg', 800, 800, 'James and Hannah Bradley', [50, 24]) },
      { name: 'Joanna Woodward', role: 'Church Clerk & Administrative Assistant', text: 'A mom of two sons who grew up here at Roanoke Baptist. She graduated from Providence Baptist College in Elgin, Illinois.', photo: p('joanna-woodward.jpg', 800, 800, 'Joanna Woodward', [50, 30]) },
    ],
    torch: [
      { name: 'Mike Tarr', role: 'Pastor', photo: p('torch-staff-mike-tarr.jpg', 520, 520, 'Mike Tarr') },
      { name: 'James Bradley', role: 'Outreach Director', photo: p('torch-staff-james-bradley.jpg', 520, 520, 'James Bradley') },
      { name: 'Jon Lakie', role: 'Youth Pastor', photo: p('torch-staff-jon-lakie.jpg', 520, 520, 'Jon Lakie') },
      { name: 'Jason Tarr', role: 'Assistant Pastor', photo: p('torch-staff-jason-tarr.jpg', 520, 520, 'Jason Tarr') },
    ],
  },
  gallery: {
    photos: [
      { photo: p('choir-singing-at-roanoke-baptist.jpg', 1448, 1086, 'The choir singing during a service at Roanoke Baptist Church', [50, 42]) },
      { photo: p('roanoke-baptist-youth-group.jpg', 860, 645, 'Roanoke Baptist youth group') },
      { photo: p('christmas-cantata-at-roanoke-baptist.jpg', 860, 645, 'Christmas cantata at Roanoke Baptist') },
      { photo: p('teens-night-out-bowling.jpg', 620, 465, 'Teens night out bowling') },
      { photo: p('ice-skating-with-the-youth-group.jpg', 540, 698, 'Ice skating with the youth group', [50, 12]) },
      { photo: p('church-family-outing.jpg', 548, 308, 'Church family outing') },
    ],
  },
  ministries: {
    intro: { text: 'There is a place for every member of your family to grow and serve.' },
    cards: [
      { name: 'Kids', text: '', points: ['Nursery provided for each service (0-3)', 'Wednesday night clubs (ages 4-6th grade)', 'Wednesday choir (grades 1st-6th)', 'Monthly Kids Missionary Club (grades 1st-6th)'], photo: p('ministry-kids.jpg', 1024, 700, 'Kids ministry', [50, 50]), whole: false },
      { name: 'Teens', text: '', points: ['Wednesday night teaching and training', 'Wednesday night choir', 'Wednesday afternoon soul-winning', 'Teen activities (all for grades 7th-12th)'], photo: p('ministry-teens.jpg', 1024, 768, 'Teens ministry', [50, 50]), whole: false },
      { name: 'College and Career', text: '', points: ['Sunday morning class', 'Regular activities'], photo: p('ministry-college-and-career.jpg', 1000, 750, 'College and Career ministry', [50, 50]), whole: false },
      { name: 'North of 62', text: 'Monthly activities for those 62 and above.', points: [], photo: p('ministry-north-of-62.jpg', 1024, 633, 'North of 62 Senior Adult Ministry sign', [50, 50]), whole: false },
      { name: 'Christian School', text: 'Traditional classroom setting for K-12.', points: [], photo: p('ministry-christian-school.png', 688, 688, 'Roanoke Baptist School logo', [50, 50]), whole: true },
    ],
  },
  outreach: {
    intro: { text: 'Our global mission is an extension of our local one: to reach the world from Roanoke, Indiana.' },
    cards: [
      { name: 'Bus Ministry', text: 'Three bus routes go into Fort Wayne every Sunday.', points: [], photo: p('outreach-bus.jpg', 1024, 578, 'Bus ministry bus', [0, 50]), whole: false },
      { name: 'Missions', text: "We support missionary families and endeavors around the world. Our Ladies' Missionary Fellowship meets once a month on Monday evening at 7:00 PM.", points: [], photo: p('outreach-missions.jpg', 1024, 700, 'Ladies Missionary Fellowship Global Impact graphic', [50, 50]), whole: false },
    ],
    banner: {
      label: 'Around The World',
      heading: 'Boldly Go',
      verse: '"And he said unto them, Go ye into all the world, and preach the gospel to every creature."',
      ref: 'Mark 16:15',
      photo: p('missions-flag-display-boldly-go.jpg', 1200, 801, 'Boldly Go missions flag display at Roanoke Baptist Church'),
    },
  },
  visit: {
    expect: [
      { label: 'Come As You Are', text: 'No need to dress up or have it all figured out. Just come, and you will be welcomed warmly.' },
      { label: 'Your Family Is Welcome', text: 'A clean, safe, loving nursery is staffed by trained volunteers, and there are classes for every age.' },
      { label: 'Bible Preaching & Singing', text: 'Expect heartfelt congregational singing and clear, practical preaching from the Bible.' },
      { label: 'Need A Ride?', text: 'Our bus ministry offers free transportation to Sunday morning service. Call us to set it up.' },
    ],
    contact: {
      street: '11015 Lafayette Center Road', city: 'Roanoke', state: 'Indiana', zip: '46783',
      phone: '(260) 478-5500', email: 'Roanokebaptist.in@outlook.com', facebook: 'https://www.facebook.com/RoanokeBaptistChurch/',
    },
  },
};
