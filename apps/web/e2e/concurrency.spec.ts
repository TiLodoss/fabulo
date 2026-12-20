import { createRoom, expect, expectLobby, fillJoinForm, lobbyHeading, test } from "./fixtures";

test("two players claiming the same username at once: exactly one gets it", async ({
  newPlayer,
}) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  const rivals = await Promise.all([newPlayer(), newPlayer()]);
  await Promise.all(rivals.map((page) => fillJoinForm(page, roomCode, "Grace")));

  const results = await Promise.all(
    rivals.map(async (page) => {
      const response = page.waitForResponse("**/claim-username");
      await page.getByRole("button", { name: "Rejoindre la salle" }).click();
      return { page, status: (await response).status() };
    }),
  );

  expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
  const winner = results.find(({ status }) => status === 201)!.page;
  const loser = results.find(({ status }) => status === 409)!.page;

  await expectLobby(winner, ["Ada", "Grace"], "Grace");
  await expect(loser.getByTestId("error-message")).toHaveText(
    "Ce nom est déjà pris dans cette salle.",
  );
  await expect(lobbyHeading(loser)).toBeHidden();
});

test("a burst of claims never fails on database contention", async ({ newPlayer, request }) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  const claim = async (username: string) => {
    const url = `/api/local/rooms/${roomCode}/claim-username`;
    return (await request.post(url, { data: { username } })).status();
  };

  // A full room arriving at once, with ten of them fighting over the same name.
  const contested = Array.from({ length: 10 }, () => claim("Grace"));
  const distinct = Array.from({ length: 10 }, (_, index) => claim(`Player ${index}`));

  expect((await Promise.all(contested)).sort()).toEqual([201, ...Array(9).fill(409)]);
  expect(await Promise.all(distinct)).toEqual(Array(10).fill(201));
});
