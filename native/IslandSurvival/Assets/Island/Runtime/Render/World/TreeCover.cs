using System.Collections.Generic;
using Island.Simulation;
using UnityEngine;
using UnityEngine.Rendering;

namespace Island.World
{
    // Let the whole tree recede when the camera passes through its trunk.
    // Keep its shadow on the ground so the lighting doesn't pop at the boundary.
    public sealed class TreeCover
    {
        sealed class Tree
        {
            public Point root;
            public float radius, visibility = 1;
            public Renderer trunk, leaves;
        }

        readonly List<Tree> trees = new List<Tree>();
        readonly MaterialPropertyBlock tint = new MaterialPropertyBlock();
        static readonly int TintId = Shader.PropertyToID("_Tint");

        public void Register(Vector3 root, float radius, Transform trunk, Transform leaves)
        {
            trees.Add(new Tree
            {
                root = Surface.Project(root),
                radius = radius,
                trunk = trunk.GetComponent<Renderer>(),
                leaves = leaves.GetComponent<Renderer>()
            });
        }

        public void ClearView(Vector3 camera, Vector3 player)
        {
            var start = Surface.Project(camera);
            var ray = Surface.Project(player) - start;
            float inverse = 1 / Mathf.Max(ray.LengthSquared, .001f);
            foreach (var tree in trees)
            {
                var toTree = tree.root - start;
                float along = toTree.Dot(ray) * inverse;
                var gap = toTree - ray * Mathf.Clamp01(along);
                // Stop fading as the camera passes the player, even when hugging a tree.
                float distance = gap.Length - tree.radius + Mathf.Max(0, along - .81f) * 3;
                float visibility = Mathf.SmoothStep(0, 1, Mathf.InverseLerp(.65f, 1.19f, distance));
                if (tree.visibility == visibility)
                    continue;
                tree.visibility = visibility;
                tint.SetColor(TintId, new Color(1, 1, 1, visibility));
                Apply(tree.trunk, visibility);
                Apply(tree.leaves, visibility);
            }
        }

        void Apply(Renderer renderer, float visibility)
        {
            renderer.shadowCastingMode = visibility == 0 ? ShadowCastingMode.ShadowsOnly : ShadowCastingMode.On;
            renderer.SetPropertyBlock(visibility == 0 || visibility == 1 ? null : tint);
        }
    }
}
