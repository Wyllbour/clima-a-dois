import { sqliteTable, text, primaryKey, integer, uniqueIndex, index } from 'drizzle-orm/sqlite-core';
export const entries=sqliteTable('entries',{userId:text('user_id').notNull(),date:text('date').notNull(),payload:text('payload'),updatedAt:text('updated_at').notNull()},table=>[primaryKey({columns:[table.userId,table.date]})]);

export const sharedCalendar=sqliteTable('shared_calendar',{id:text('id').primaryKey(),ownerId:text('owner_id').notNull()});

export const cdProfiles=sqliteTable('cd_profiles',{userId:text('user_id').primaryKey(),name:text('name').notNull()});
export const cdCouples=sqliteTable('cd_couples',{id:text('id').primaryKey(),createdAt:integer('created_at').notNull()});
export const cdMembers=sqliteTable('cd_members',{userId:text('user_id').primaryKey(),coupleId:text('couple_id').notNull().references(()=>cdCouples.id),slot:text('slot').notNull()},t=>[uniqueIndex('cd_members_couple_slot').on(t.coupleId,t.slot)]);
export const cdInvites=sqliteTable('cd_invites',{codeHash:text('code_hash').primaryKey(),coupleId:text('couple_id').notNull().references(()=>cdCouples.id),expiresAt:integer('expires_at').notNull()});
export const cdEntries=sqliteTable('cd_entries',{ownerKey:text('owner_key').notNull(),date:text('date').notNull(),payload:text('payload'),updatedAt:text('updated_at').notNull(),authorId:text('author_id').notNull(),revision:text('revision').notNull().default('')},t=>[primaryKey({columns:[t.ownerKey,t.date]})]);
export const cdLegacyClaims=sqliteTable('cd_legacy_claims',{legacyOwner:text('legacy_owner').primaryKey(),userId:text('user_id').notNull()});
export const cdRateLimits=sqliteTable('cd_rate_limits',{key:text('key').primaryKey(),hits:integer('hits').notNull(),expiresAt:integer('expires_at').notNull()});
export const cdDeletedAccounts=sqliteTable('cd_deleted_accounts',{userId:text('user_id').primaryKey()});

export const cdMessages=sqliteTable('cd_messages',{id:text('id').primaryKey(),coupleId:text('couple_id').notNull().references(()=>cdCouples.id),authorId:text('author_id').notNull(),body:text('body').notNull(),createdAt:integer('created_at').notNull()},t=>[index('cd_messages_couple_time').on(t.coupleId,t.createdAt)]);

export const socialProfiles=sqliteTable('cd_social',{sex:text('sex',{enum:['male','female','undisclosed']}).notNull().default('undisclosed'),userId:text('user_id').primaryKey(),username:text('username').notNull(),code:text('code').notNull(),bio:text('bio').notNull().default(''),photo:text('photo').notNull().default(''),visibility:text('visibility').notNull().default('friends'),showCouple:integer('show_couple').notNull().default(0),emailHash:text('email_hash').notNull(),createdAt:integer('created_at').notNull()},t=>[uniqueIndex('social_username').on(t.username),uniqueIndex('social_code').on(t.code),uniqueIndex('social_email').on(t.emailHash)]);
export const referralsPending=sqliteTable('cd_referral_pending',{coupleId:text('couple_id'),emailHash:text('email_hash').primaryKey(),invitee:text('invitee').notNull(),inviter:text('inviter').notNull(),createdAt:integer('created_at').notNull()},t=>[uniqueIndex('pending_invitee').on(t.invitee)]);
export const referrals=sqliteTable('cd_referrals',{invitee:text('invitee').primaryKey(),inviter:text('inviter').notNull(),emailHash:text('email_hash').notNull(),createdAt:integer('created_at').notNull()},t=>[uniqueIndex('referral_email').on(t.emailHash),index('referral_inviter').on(t.inviter,t.createdAt)]);
export const xpLedger=sqliteTable('cd_xp',{id:text('id').primaryKey(),userId:text('user_id').notNull(),amount:integer('amount').notNull(),reason:text('reason').notNull(),createdAt:integer('created_at').notNull()},t=>[index('xp_user').on(t.userId,t.createdAt)]);
export const friends=sqliteTable('cd_friends',{coupleId:text('couple_id'),targetCoupleId:text('target_couple_id'),low:text('low').notNull(),high:text('high').notNull(),requester:text('requester').notNull(),status:text('status').notNull(),source:text('source').notNull(),favoriteLow:integer('favorite_low').notNull().default(0),favoriteHigh:integer('favorite_high').notNull().default(0),createdAt:integer('created_at').notNull()},t=>[primaryKey({columns:[t.low,t.high]}),index('friends_high').on(t.high,t.status)]);
export const blocks=sqliteTable('cd_blocks',{userId:text('user_id').notNull(),target:text('target').notNull()},t=>[primaryKey({columns:[t.userId,t.target]}),index('blocks_target').on(t.target)]);
export const notifications=sqliteTable('cd_notifications',{id:text('id').primaryKey(),userId:text('user_id').notNull(),actor:text('actor'),kind:text('kind').notNull(),message:text('message').notNull(),read:integer('read').notNull().default(0),createdAt:integer('created_at').notNull()},t=>[index('notifications_user').on(t.userId,t.createdAt)]);
export const socialPosts=sqliteTable('cd_posts',{id:text('id').primaryKey(),userId:text('user_id').notNull(),body:text('body').notNull(),createdAt:integer('created_at').notNull()},t=>[index('posts_time').on(t.createdAt,t.id)]);
export const socialComments=sqliteTable('cd_comments',{id:text('id').primaryKey(),postId:text('post_id').notNull(),userId:text('user_id').notNull(),body:text('body').notNull(),createdAt:integer('created_at').notNull()},t=>[index('comments_post').on(t.postId,t.createdAt)]);
export const socialLikes=sqliteTable('cd_likes',{postId:text('post_id').notNull(),userId:text('user_id').notNull()},t=>[primaryKey({columns:[t.postId,t.userId]})]);
export const coupleSocial=sqliteTable('cd_couple_social',{coupleId:text('couple_id').primaryKey(),photo:text('photo').notNull().default(''),proposal:text('proposal').notNull().default(''),proposer:text('proposer').notNull().default(''),revision:text('revision').notNull().default('')});
export const coupleFriends=sqliteTable('cd_couple_friends',{id:text('id').primaryKey(),pairA:text('pair_a').notNull(),pairB:text('pair_b').notNull(),members:text('members').notNull(),createdAt:integer('created_at').notNull()},t=>[uniqueIndex('couple_friend_pair').on(t.pairA,t.pairB)]);
export const coupleApprovals=sqliteTable('cd_couple_approvals',{requestId:text('request_id').notNull(),userId:text('user_id').notNull()},t=>[primaryKey({columns:[t.requestId,t.userId]})]);
export const gameActivities=sqliteTable('cd_activities',{id:text('id').primaryKey(),creator:text('creator').notNull(),coupleId:text('couple_id').notNull(),participants:text('participants').notNull(),kind:text('kind').notNull(),title:text('title').notNull(),description:text('description').notNull(),category:text('category').notNull(),intensity:text('intensity').notNull(),visibility:text('visibility').notNull(),deadline:text('deadline'),status:text('status').notNull(),experienceId:text('experience_id'),points:text('points').notNull(),createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull()},t=>[index('activity_couple_status').on(t.coupleId,t.status),index('activity_creator').on(t.creator,t.createdAt)]);
export const gameApprovals=sqliteTable('cd_activity_approvals',{activityId:text('activity_id').notNull(),userId:text('user_id').notNull(),kind:text('kind').notNull()},t=>[primaryKey({columns:[t.activityId,t.userId,t.kind]})]);
export const gameDaily=sqliteTable('cd_daily',{coupleId:text('couple_id').notNull(),date:text('date').notNull(),activityId:text('activity_id').notNull()},t=>[primaryKey({columns:[t.coupleId,t.date]})]);
export const gameExperience=sqliteTable('cd_experiences',{id:text('id').primaryKey(),coupleId:text('couple_id'),title:text('title').notNull(),description:text('description').notNull(),category:text('category').notNull(),difficulty:text('difficulty').notNull()},t=>[index('experience_couple').on(t.coupleId)]);
export const gameMarks=sqliteTable('cd_experience_marks',{experienceId:text('experience_id').notNull(),userId:text('user_id').notNull(),favorite:integer('favorite').notNull().default(0),wish:integer('wish').notNull().default(0)},t=>[primaryKey({columns:[t.experienceId,t.userId]})]);
export const gameExperienceAward=sqliteTable('cd_experience_awards',{coupleId:text('couple_id').notNull(),experienceId:text('experience_id').notNull(),activityId:text('activity_id').notNull()},t=>[primaryKey({columns:[t.coupleId,t.experienceId]})]);
export const coupleXP=sqliteTable('cd_couple_xp',{id:text('id').primaryKey(),coupleId:text('couple_id').notNull(),amount:integer('amount').notNull(),reason:text('reason').notNull(),createdAt:integer('created_at').notNull()},t=>[index('couple_xp_time').on(t.coupleId,t.createdAt)]);
export const gameConfig=sqliteTable('cd_game_config',{kind:text('kind').primaryKey(),individual:integer('individual').notNull(),couple:integer('couple').notNull()});
export const gameAdmins=sqliteTable('cd_game_admins',{userId:text('user_id').primaryKey()});
export const gameAudit=sqliteTable('cd_game_audit',{id:text('id').primaryKey(),userId:text('user_id').notNull(),action:text('action').notNull(),details:text('details').notNull(),createdAt:integer('created_at').notNull()});
export const gamePreferences=sqliteTable('cd_game_preferences',{userId:text('user_id').primaryKey(),adultAt:integer('adult_at').notNull(),notifications:integer('notifications').notNull().default(1)});

export const cdPlaySessions=sqliteTable("cd_play_sessions",{id:text("id").primaryKey(),host:text("host").notNull(),coupleId:text("couple_id").notNull(),game:text("game").notNull(),mode:text("mode").notNull(),intensity:text("intensity").notNull(),reveal:integer("reveal").notNull().default(0),state:text("state").notNull(),version:integer("version").notNull().default(0),round:integer("round").notNull().default(0),turn:integer("turn").notNull().default(0),content:text("content").notNull().default("{}"),startedAt:integer("started_at"),updatedAt:integer("updated_at").notNull(),expiresAt:integer("expires_at").notNull()});

export const cdPlayPeople=sqliteTable("cd_play_people",{sessionId:text("session_id").notNull(),userId:text("user_id").notNull(),coupleId:text("couple_id"),accepted:integer("accepted").notNull().default(0),lastSeen:integer("last_seen").notNull().default(0)},t=>[primaryKey({columns:[t.sessionId,t.userId]})]);

export const cdPlayEvents=sqliteTable("cd_play_events",{sessionId:text("session_id").notNull(),eventId:text("event_id").notNull(),version:integer("version").notNull(),createdAt:integer("created_at").notNull()},t=>[primaryKey({columns:[t.sessionId,t.eventId]}),uniqueIndex('play_event_version').on(t.sessionId,t.version)]);

export const cdPlayAnswers=sqliteTable("cd_play_answers",{sessionId:text("session_id").notNull(),round:integer("round").notNull(),userId:text("user_id").notNull(),answer:text("answer").notNull()},t=>[primaryKey({columns:[t.sessionId,t.round,t.userId]})]);

export const cdPlayFavorites=sqliteTable("cd_play_favorites",{userId:text("user_id").notNull(),game:text("game").notNull()},t=>[primaryKey({columns:[t.userId,t.game]})]);

export const cdStories=sqliteTable("cd_stories",{id:text("id").primaryKey(),author:text("author").notNull(),coupleId:text("couple_id"),partner:text("partner"),approved:integer("approved").notNull().default(0),image:text("image").notNull(),createdAt:integer("created_at").notNull(),expiresAt:integer("expires_at").notNull()});

export const cdStoryViews=sqliteTable("cd_story_views",{storyId:text("story_id").notNull(),userId:text("user_id").notNull(),consumedAt:integer("consumed_at").notNull()},t=>[primaryKey({columns:[t.storyId,t.userId]})]);

export const cdSuggestions=sqliteTable("cd_suggestions",{id:text("id").primaryKey(),kind:text("kind").notNull(),title:text("title").notNull(),description:text("description").notNull(),category:text("category").notNull(),mode:text("mode").notNull(),intensity:text("intensity").notNull(),xp:integer("xp").notNull(),state:text("state").notNull().default("pending"),createdAt:integer("created_at").notNull(),publishedId:text("published_id")});

export const cdCatalogSeen=sqliteTable("cd_catalog_seen",{userId:text("user_id").primaryKey(),seenAt:integer("seen_at").notNull()});

export const cdCatalogUpdates=sqliteTable("cd_catalog_updates",{experienceId:text("experience_id").primaryKey(),createdAt:integer("created_at").notNull(),mode:text("mode").notNull(),individual:integer("individual").notNull(),couple:integer("couple").notNull()});

export const cdShareProposals=sqliteTable("cd_share_proposals",{activityId:text("activity_id").primaryKey(),proposer:text("proposer").notNull(),coupleId:text("couple_id").notNull(),text:text("text").notNull(),revision:text("revision").notNull(),published:integer("published").notNull().default(0)});

export const cdShareApprovals=sqliteTable("cd_share_approvals",{activityId:text("activity_id").notNull(),userId:text("user_id").notNull(),revision:text("revision").notNull()},t=>[primaryKey({columns:[t.activityId,t.userId]})]);

export const cdPrivateChats=sqliteTable("cd_private_chats",{id:text("id").primaryKey(),kind:text("kind").notNull(),members:text("members").notNull(),createdAt:integer("created_at").notNull()},t=>[uniqueIndex('cd_private_chat_members').on(t.kind,t.members)]);

export const cdPrivateMessages=sqliteTable("cd_private_messages",{id:text("id").notNull(),chatId:text("chat_id").notNull(),author:text("author").notNull(),body:text("body").notNull(),createdAt:integer("created_at").notNull()},t=>[primaryKey({columns:[t.chatId,t.id]}),index('cd_private_messages_time').on(t.chatId,t.createdAt)]);

export const partnerSignups=sqliteTable('cd_partner_signups',{userId:text('user_id').primaryKey(),emailHash:text('email_hash').notNull(),inviteHash:text('invite_hash').notNull(),coupleId:text('couple_id').notNull(),createdAt:integer('created_at').notNull()},t=>[index('cd_partner_signups_invite').on(t.inviteHash)]);

export const cdTruthRounds=sqliteTable("cd_truth_rounds",{sessionId:text("session_id").notNull(),round:integer("round").notNull(),payload:text("payload").notNull(),updatedAt:integer("updated_at").notNull()},t=>[primaryKey({columns:[t.sessionId,t.round]})]);
