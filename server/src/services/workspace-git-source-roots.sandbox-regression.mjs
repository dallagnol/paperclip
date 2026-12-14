import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { readWorkspaceGitSourceRoots as read, readNestedWorkspaceGitSourceRoots as nested, readWorkspaceGitLinkedRoots as linked } from './workspace-git-source-roots.ts';
const fail = /workspace_git_source_unproven/;
const git = (cwd,...args) => execFileSync('git',['-C',cwd,...args],{stdio:'pipe'});
async function fixture(t){const root=await fs.mkdtemp(path.join(os.tmpdir(),'paperclip-source-test-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));return root;}
async function repo(p){await fs.mkdir(p,{recursive:true});git(p,'init','--initial-branch=main');return p;}
test('standalone empty marker is ignored and not deleted',async t=>{const p=await fixture(t);const m=path.join(p,'.git');await fs.mkdir(m);assert.equal(await read(p),null);assert.deepEqual(await nested(p),[]);assert.ok((await fs.lstat(m)).isDirectory());});
test('empty nested marker preserves discovery of parent repository and identity',async t=>{const p=await repo(await fixture(t));const w=path.join(p,'engineering');await fs.mkdir(path.join(w,'.git'),{recursive:true});const orig=await read(p);assert.equal(await read(w),null);assert.deepEqual(await read(w,{ancestors:true}),orig);assert.deepEqual(await nested(p),[orig]);assert.deepEqual(await nested(w),[]);});
test('repeated admissions after empty marker recreation',async t=>{const p=await repo(await fixture(t));const w=path.join(p,'engineering');await fs.mkdir(w);const expected=await read(p);for(let i=0;i<10;i++){await fs.mkdir(path.join(w,'.git'));assert.deepEqual(await read(w,{ancestors:true}),expected);assert.deepEqual(await nested(w),[]);await fs.rmdir(path.join(w,'.git'));} });
test('nested genuine repository is still discovered under empty marker',async t=>{const p=await fixture(t);await fs.mkdir(path.join(p,'.git'));const q=await repo(path.join(p,'inner'));assert.deepEqual(await nested(p),[await read(q)]);});
test('nonempty invalid .git directory remains rejected',async t=>{const p=await fixture(t);await fs.mkdir(path.join(p,'.git'));await fs.writeFile(path.join(p,'.git','unknown'),'x');await assert.rejects(read(p),fail);await assert.rejects(nested(p),fail);});
test('empty regular .git file remains rejected',async t=>{const p=await fixture(t);await fs.writeFile(path.join(p,'.git'),'');await assert.rejects(read(p),fail);await assert.rejects(nested(p),fail);});
test('symlink .git to empty directory remains rejected',async t=>{const p=await fixture(t);await fs.mkdir(path.join(p,'target'));await fs.symlink(path.join(p,'target'),path.join(p,'.git'));await assert.rejects(read(p),fail);await assert.rejects(nested(p),fail);});
test('dangling .git symlink remains rejected',async t=>{const p=await fixture(t);await fs.symlink(path.join(p,'absent'),path.join(p,'.git'));await assert.rejects(read(p),fail);await assert.rejects(nested(p),fail);});
test('bare Git-like marker remains rejected alongside empty .git',async t=>{const p=await fixture(t);await fs.mkdir(path.join(p,'.git'));await fs.mkdir(path.join(p,'objects'));await fs.writeFile(path.join(p,'HEAD'),'ref: refs/heads/main\n');await assert.rejects(read(p),fail);await assert.rejects(nested(p),fail);});
test('genuine repository keeps its physical source and fingerprint',async t=>{const p=await repo(await fixture(t));const a=await read(p);assert.equal(a.root,p);assert.equal(a.gitDirectory.path,path.join(p,'.git'));assert.equal(a.objectDirectories[0].path,path.join(p,'.git','objects'));assert.deepEqual(await read(p),a);assert.deepEqual(await nested(p),[a]);});
test('existing linked worktree remains discoverable',async t=>{const base=await fixture(t);const p=await repo(path.join(base,'parent'));git(p,'-c','user.name=Lab','-c','user.email=lab@localhost','commit','--allow-empty','-m','Initial');const w=path.join(base,'linked');git(p,'worktree','add','-b','linked',w);const a=await read(p);const b=await read(w);assert.equal(b.commonDirectory.path,a.commonDirectory.path);const results=await linked(a);assert.ok(results.some(x=>x.links.some(x=>x.root.path===w)));});
