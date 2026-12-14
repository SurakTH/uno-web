import type { Server, Socket } from 'socket.io';
import type { ActionResponse, ClientToServerEvents, ServerToClientEvents } from '@uno/shared';
import type { RoomManager } from './roomManager.js';

type IOServer = Server<ClientToServerEvents, ServerToClientEvents>;
type IOSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

function wrap<T = void>(
  cb: ((res: ActionResponse<T>) => void) | undefined,
  fn: () => Promise<T>,
  checkGlobalRate?: () => void,
): void {
  const reply = typeof cb === 'function' ? cb : undefined;
  Promise.resolve()
    .then(() => {
      checkGlobalRate?.();
      return fn();
    })
    .then((data) => {
      reply?.({ ok: true, data });
    })
    .catch((err: unknown) => {
      const message =
        err instanceof Error && err.message && !(err instanceof TypeError)
          ? err.message
          : 'INVALID_PAYLOAD';
      reply?.({ ok: false, error: message });
    });
}

function createSocketRateGuard(maxHits: number, windowMs: number) {
  const timestamps: number[] = [];
  return () => {
    const now = Date.now();
    while (timestamps.length > 0 && now - timestamps[0] >= windowMs) {
      timestamps.shift();
    }
    if (timestamps.length >= maxHits) {
      throw new Error('RATE_LIMITED');
    }
    timestamps.push(now);
  };
}

export function attachSocketHandlers(_io: IOServer, manager: RoomManager, socket: IOSocket): void {
  const checkActionRate = createSocketRateGuard(60, 5_000);
  const checkCreateRate = createSocketRateGuard(6, 30_000);
  const checkJoinRate = createSocketRateGuard(12, 10_000);
  const checkPasswordRate = createSocketRateGuard(8, 30_000);
  const run = <T = void>(cb: ((res: ActionResponse<T>) => void) | undefined, fn: () => Promise<T>): void =>
    wrap(cb, fn, checkActionRate);

  socket.on('room:create', (payload, cb) => {
    run(cb, async () => {
      checkCreateRate();
      const code = await manager.createRoom(
        socket,
        payload?.rules,
        payload?.isPublic ?? true,
        payload?.name,
        payload?.password,
      );
      return { code };
    });
  });

  socket.on('room:quick_play', (cb) => {
    run(cb, async () => {
      checkJoinRate();
      const code = await manager.quickPlay(socket);
      return { code };
    });
  });

  socket.on('room:join', (payload, cb) => {
    run(cb, async () => {
      checkJoinRate();
      const code = await manager.joinRoom(
        socket,
        String(payload?.code ?? ''),
        payload?.password,
        payload?.inviteToken,
      );
      return { code };
    });
  });

  socket.on('room:nudge', (payload, cb) => {
    run(cb, () => manager.nudgePlayer(socket, String(payload?.targetPlayerId ?? '')));
  });

  socket.on('room:leave', (cb) => {
    run(cb, () => manager.leaveCurrentRoom(socket));
  });

  socket.on('room:update_rules', (payload, cb) => {
    run(cb, () => manager.updateRules(socket, payload?.rules ?? {}));
  });

  socket.on('room:update_visibility', (payload, cb) => {
    run(cb, () => manager.updateVisibility(socket, Boolean(payload?.isPublic)));
  });

  socket.on('room:update_name', (payload, cb) => {
    run(cb, () => manager.updateRoomName(socket, String(payload?.name ?? '')));
  });

  socket.on('room:shuffle_seats', (cb) => {
    run(cb, () => manager.shuffleSeats(socket));
  });

  socket.on('room:transfer_host', (payload, cb) => {
    run(cb, () => manager.transferHost(socket, String(payload?.targetPlayerId ?? '')));
  });

  socket.on('room:add_bot', (payload, cb) => {
    run(cb, () => manager.addBot(socket, payload?.difficulty));
  });

  socket.on('room:update_bot_difficulty', (payload, cb) => {
    run(cb, () =>
      manager.updateBotDifficulty(
        socket,
        String(payload?.targetPlayerId ?? ''),
        payload?.difficulty,
      ),
    );
  });

  socket.on('room:remove_player', (payload, cb) => {
    run(cb, () => manager.removePlayer(socket, String(payload?.targetPlayerId ?? '')));
  });

  socket.on('room:start', (payloadOrCb, maybeCb) => {
    const cb = typeof payloadOrCb === 'function' ? payloadOrCb : maybeCb;
    const force = typeof payloadOrCb === 'object' && payloadOrCb !== null ? Boolean(payloadOrCb.force) : false;
    run(cb, () => manager.startGame(socket, force));
  });

  socket.on('room:toggle_ready', (cb) => {
    run(cb, () => manager.toggleReady(socket));
  });

  socket.on('room:update_password', (payload, cb) => {
    run(cb, async () => {
      checkPasswordRate();
      return manager.updatePassword(socket, String(payload?.password ?? ''));
    });
  });

  socket.on('room:rematch', (cb) => {
    run(cb, () => manager.rematch(socket));
  });

  socket.on('room:return_lobby', (cb) => {
    run(cb, () => manager.returnToLobby(socket));
  });

  socket.on('room:toggle_pause', (cb) => {
    run(cb, () => manager.togglePause(socket));
  });

  socket.on('room:end_game', (cb) => {
    run(cb, () => manager.endGameByHost(socket));
  });

  socket.on('room:close', (cb) => {
    run(cb, () => manager.closeRoomByHost(socket));
  });

  socket.on('room:kick_midgame', (payload, cb) => {
    run(cb, () => manager.kickMidGame(socket, String(payload?.targetPlayerId ?? '')));
  });

  socket.on('spectator:queue_next', (payload, cb) => {
    run(cb, () => manager.toggleSpectatorQueue(socket, Boolean(payload?.wantsToJoin)));
  });

  socket.on('spectator:cheer', (payload, cb) => {
    run(cb, () => {
      const targetId =
        payload?.targetPlayerId === null || payload?.targetPlayerId === undefined
          ? null
          : String(payload.targetPlayerId);
      return manager.cheerPlayer(socket, targetId);
    });
  });

  socket.on('spectator:predict', (payload, cb) => {
    run(cb, () => manager.spectatorPredict(socket, String(payload?.targetPlayerId ?? '')));
  });

  socket.on('game:play_card', (payload, cb) => {
    run(cb, () => manager.playCardAction(socket, String(payload?.cardId ?? ''), payload?.chosenColor));
  });

  socket.on('game:play_cards', (payload, cb) => {
    run(cb, () =>
      manager.playCardsAction(
        socket,
        Array.isArray(payload?.cardIds) ? payload.cardIds : [],
        payload?.chosenColor,
      ),
    );
  });

  socket.on('game:jump_in', (payload, cb) => {
    run(cb, () => manager.jumpInAction(socket, String(payload?.cardId ?? '')));
  });

  socket.on('game:toggle_autoplay', (payload, cb) => {
    run(cb, () => manager.toggleAutoPlayAction(socket, Boolean(payload?.enabled)));
  });

  socket.on('game:draw_card', (cb) => {
    run(cb, () => manager.drawCardAction(socket));
  });

  socket.on('game:pass_turn', (cb) => {
    run(cb, () => manager.passTurnAction(socket));
  });

  socket.on('game:choose_color', (payload, cb) => {
    run(cb, () => manager.chooseColorAction(socket, payload?.color));
  });

  socket.on('game:choose_swap', (payload, cb) => {
    run(cb, () => manager.chooseSwapAction(socket, String(payload?.targetPlayerId ?? '')));
  });

  socket.on('game:choose_target4', (payload, cb) => {
    run(cb, () =>
      manager.chooseTarget4Action(socket, payload?.color, String(payload?.targetPlayerId ?? '')),
    );
  });

  socket.on('game:wild4_response', (payload, cb) => {
    run(cb, () => manager.respondWild4Action(socket, payload?.action));
  });

  socket.on('game:call_uno', (cb) => {
    run(cb, () => manager.callUnoAction(socket));
  });

  socket.on('game:catch_uno', (payload, cb) => {
    run(cb, () => manager.catchUnoAction(socket, String(payload?.targetPlayerId ?? '')));
  });

  socket.on('chat:send', (payload, cb) => {
    run(cb, () => manager.sendChat(socket, String(payload?.text ?? '')));
  });

  socket.on('emote:send', (payload, cb) => {
    run(cb, () => manager.sendEmote(socket, String(payload?.emoji ?? '')));
  });

  socket.on('taunt:send', (payload, cb) => {
    run(cb, () => manager.sendTaunt(socket, String(payload?.phraseKey ?? '')));
  });

  socket.on('soundboard:send', (payload, cb) => {
    run(cb, () => manager.sendSoundboard(socket, payload?.sound));
  });

  socket.on('disconnect', () => {
    void manager.handleDisconnect(socket);
  });
}
